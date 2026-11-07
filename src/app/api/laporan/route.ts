import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // RBAC: Only Owner and Manager can view financial reports
    if (session.role === 'Staff') {
      return NextResponse.json(
        { error: 'Staff tidak memiliki izin untuk mengakses laporan keuangan.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month') || 'all';
    const year = searchParams.get('year') || '2026';

    // 1. Build date range for journal transactions
    let dateStart: Date | undefined;
    let dateEnd: Date | undefined;

    if (year !== 'all') {
      const y = parseInt(year);
      if (month !== 'all') {
        const m = parseInt(month) - 1;
        dateStart = new Date(y, m, 1, 0, 0, 0, 0);
        dateEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
      } else {
        dateStart = new Date(y, 0, 1, 0, 0, 0, 0);
        dateEnd = new Date(y, 11, 31, 23, 59, 59, 999);
      }
    }

    // 2. Fetch Organization and Accounts
    const organisasi = await prisma.organisasi.findUnique({
      where: { id: session.id_organisasi },
    });

    const accounts = await prisma.coa.findMany({
      where: { id_organisasi: session.id_organisasi },
      orderBy: { kode_akun: 'asc' },
    });

    // 3. Fetch journals and details within the period
    const journalFilter: {
      id_organisasi: string;
      tanggal?: { gte?: Date; lte?: Date };
    } = {
      id_organisasi: session.id_organisasi,
    };

    if (dateStart && dateEnd) {
      journalFilter.tanggal = { gte: dateStart, lte: dateEnd };
    }

    const journals = await prisma.jurnal.findMany({
      where: journalFilter,
      include: {
        details: true,
      },
    });

    // Aggregate debit and credit mutations for the period
    const periodDebitMap: Record<string, number> = {};
    const periodCreditMap: Record<string, number> = {};

    for (const j of journals) {
      for (const d of j.details) {
        periodDebitMap[d.id_coa] = (periodDebitMap[d.id_coa] || 0) + d.debit;
        periodCreditMap[d.id_coa] = (periodCreditMap[d.id_coa] || 0) + d.kredit;
      }
    }

    // 4. Also fetch cumulative journal movements up to dateEnd for Balance Sheet
    const cumulativeFilter: {
      id_organisasi: string;
      tanggal?: { lte?: Date };
    } = {
      id_organisasi: session.id_organisasi,
    };

    if (dateEnd) {
      cumulativeFilter.tanggal = { lte: dateEnd };
    }

    const cumulativeDetails = await prisma.jurnalDetail.findMany({
      where: {
        jurnal: cumulativeFilter,
      },
      select: {
        id_coa: true,
        debit: true,
        kredit: true,
      },
    });

    const cumulativeDebitMap: Record<string, number> = {};
    const cumulativeCreditMap: Record<string, number> = {};

    for (const d of cumulativeDetails) {
      cumulativeDebitMap[d.id_coa] = (cumulativeDebitMap[d.id_coa] || 0) + d.debit;
      cumulativeCreditMap[d.id_coa] = (cumulativeCreditMap[d.id_coa] || 0) + d.kredit;
    }

    // -------------------------------------------------------------
    // REPORT 1: LAPORAN LABA RUGI (INCOME STATEMENT - SAK EMKM)
    // -------------------------------------------------------------
    // Pendapatan Usaha (Revenue)
    const pendapatanAccounts = accounts
      .filter((a) => a.kelompok_akun === 'Pendapatan')
      .map((a) => {
        const d = periodDebitMap[a.id] || 0;
        const k = periodCreditMap[a.id] || 0;
        const nilai = k - d; // normal balance is credit
        return { ...a, nilai };
      });
    const totalPendapatan = pendapatanAccounts.reduce((sum, a) => sum + a.nilai, 0);

    // Beban Pokok Penjualan (HPP)
    const hppAccounts = accounts
      .filter((a) => a.kelompok_akun === 'HPP')
      .map((a) => {
        const d = periodDebitMap[a.id] || 0;
        const k = periodCreditMap[a.id] || 0;
        const nilai = d - k; // normal balance is debit
        return { ...a, nilai };
      });
    const totalHpp = hppAccounts.reduce((sum, a) => sum + a.nilai, 0);

    const labaKotor = totalPendapatan - totalHpp;

    // Beban Operasional
    const bebanAccounts = accounts
      .filter((a) => a.kelompok_akun === 'Beban')
      .map((a) => {
        const d = periodDebitMap[a.id] || 0;
        const k = periodCreditMap[a.id] || 0;
        const nilai = d - k; // normal balance is debit
        return { ...a, nilai };
      });
    const totalBebanOperasional = bebanAccounts.reduce((sum, a) => sum + a.nilai, 0);

    // Laba Bersih Periode Berjalan
    const labaBersih = labaKotor - totalBebanOperasional;

    // -------------------------------------------------------------
    // REPORT 2: LAPORAN POSISI KEUANGAN (BALANCE SHEET / NERACA - SAK EMKM)
    // -------------------------------------------------------------
    // Aset
    const asetAccounts = accounts
      .filter((a) => a.kelompok_akun === 'Aset')
      .map((a) => {
        const d = cumulativeDebitMap[a.id] || 0;
        const k = cumulativeCreditMap[a.id] || 0;
        // Akumulasi penyusutan has normal balance Kredit
        const saldoAkhir =
          a.saldo_normal === 'Debit'
            ? (a.saldo_awal || 0) + d - k
            : (a.saldo_awal || 0) + k - d;
        return { ...a, saldoAkhir };
      });
    const totalAset = asetAccounts.reduce((sum, a) => sum + a.saldoAkhir, 0);

    // Liabilitas
    const liabilitasAccounts = accounts
      .filter((a) => a.kelompok_akun === 'Liabilitas')
      .map((a) => {
        const d = cumulativeDebitMap[a.id] || 0;
        const k = cumulativeCreditMap[a.id] || 0;
        const saldoAkhir = (a.saldo_awal || 0) + k - d;
        return { ...a, saldoAkhir };
      });
    const totalLiabilitas = liabilitasAccounts.reduce((sum, a) => sum + a.saldoAkhir, 0);

    // Ekuitas (Modal Awal + Laba Bersih Periode Berjalan)
    const ekuitasAccounts = accounts
      .filter((a) => a.kelompok_akun === 'Ekuitas')
      .map((a) => {
        const d = cumulativeDebitMap[a.id] || 0;
        const k = cumulativeCreditMap[a.id] || 0;
        const saldoAkhir =
          a.saldo_normal === 'Kredit'
            ? (a.saldo_awal || 0) + k - d
            : (a.saldo_awal || 0) + d - k;
        return { ...a, saldoAkhir };
      });
    const totalModalPokok = ekuitasAccounts.reduce((sum, a) => sum + a.saldoAkhir, 0);
    const totalEkuitas = totalModalPokok + labaBersih;

    // Check Balance
    const isSeimbang = Math.abs(totalAset - (totalLiabilitas + totalEkuitas)) < 1;

    // -------------------------------------------------------------
    // REPORT 3: CATATAN ATAS LAPORAN KEUANGAN (CALK - SAK EMKM)
    // -------------------------------------------------------------
    const calk = {
      dasar_penyusunan:
        'Laporan keuangan disusun berdasarkan Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (SAK EMKM) yang disahkan oleh Ikatan Akuntan Indonesia (IAI).',
      kebijakan_aset:
        'Aset dicatat sebesar biaya perolehan historis. Kas dan setara kas mencakup kas fisik di tangan serta rekening bank operasional.',
      kebijakan_pendapatan:
        'Pendapatan dari penjualan barang atau jasa diakui pada saat transaksi selesai dan hak kepemilikan atau manfaat jasa telah berpindah ke pelanggan.',
      ringkasan_kas: asetAccounts
        .filter(
          (a) =>
            a.nama_akun.toLowerCase().includes('kas') ||
            a.nama_akun.toLowerCase().includes('bank') ||
            a.nama_akun.toLowerCase().includes('dana') ||
            a.kode_akun.startsWith('1-100') ||
            a.kode_akun === '1'
        )
        .reduce((sum, a) => sum + a.saldoAkhir, 0),
      total_transaksi_periode: journals.length,
    };

    return NextResponse.json({
      organisasi,
      periode: {
        month,
        year,
      },
      laba_rugi: {
        pendapatan: pendapatanAccounts,
        total_pendapatan: totalPendapatan,
        hpp: hppAccounts,
        total_hpp: totalHpp,
        laba_kotor: labaKotor,
        beban_operasional: bebanAccounts,
        total_beban: totalBebanOperasional,
        laba_bersih: labaBersih,
      },
      posisi_keuangan: {
        aset: asetAccounts,
        total_aset: totalAset,
        liabilitas: liabilitasAccounts,
        total_liabilitas: totalLiabilitas,
        ekuitas: ekuitasAccounts,
        laba_periode_berjalan: labaBersih,
        total_ekuitas: totalEkuitas,
        total_pasiva: totalLiabilitas + totalEkuitas,
        is_seimbang: isSeimbang,
      },
      calk,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Financial reports error:', err);
    return NextResponse.json({ error: 'Gagal menyusun laporan keuangan: ' + err }, { status: 500 });
  }
}
