import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';

export const dynamic = 'force-dynamic';

// GET: General Ledger (Buku Besar) strictly derived from POSTED journals
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    await ensureOrgMasterDefaults(session.id_organisasi, session.jenis_usaha);

    const { searchParams } = new URL(req.url);
    const id_coa = searchParams.get('id_coa');
    const kelompok = searchParams.get('kelompok') || 'all';
    const month = searchParams.get('month') || 'all';
    const year = searchParams.get('year') || String(new Date().getFullYear());

    // Fetch all accounts & periods for filters
    const allAccounts = await prisma.coa.findMany({
      where: {
        id_organisasi: session.id_organisasi,
        ...(kelompok !== 'all' ? { kelompok_akun: kelompok } : {}),
      },
      orderBy: { kode_akun: 'asc' },
    });

    const periods = await prisma.periodeAkuntansi.findMany({
      where: { id_organisasi: session.id_organisasi },
      orderBy: [{ tahun: 'desc' }, { bulan: 'desc' }],
    });

    const selectedAccount =
      (id_coa ? allAccounts.find((a) => a.id === id_coa) : null) || allAccounts[0] || null;

    if (!selectedAccount) {
      return NextResponse.json({
        accounts: allAccounts,
        periods,
        selectedAccount: null,
        mutasi: [],
        rekap: { saldo_awal: 0, total_debit: 0, total_kredit: 0, saldo_akhir: 0 },
        chartData: [],
      });
    }

    // Build period date boundaries
    let dateStart: Date | undefined;
    let dateEnd: Date | undefined;
    if (year !== 'all') {
      const y = parseInt(year, 10);
      if (month !== 'all') {
        const m = parseInt(month, 10) - 1;
        dateStart = new Date(y, m, 1, 0, 0, 0, 0);
        dateEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
      } else {
        dateStart = new Date(y, 0, 1, 0, 0, 0, 0);
        dateEnd = new Date(y, 11, 31, 23, 59, 59, 999);
      }
    }

    // 1. Calculate Opening Balance for selected period = COA.saldo_awal + POSTED mutations BEFORE dateStart
    let saldoAwalPeriode = selectedAccount.saldo_awal || 0;
    if (dateStart) {
      const priorMutations = await prisma.jurnalDetail.findMany({
        where: {
          id_coa: selectedAccount.id,
          jurnal: {
            id_organisasi: session.id_organisasi,
            status: 'Posted',
            tanggal: { lt: dateStart },
          },
        },
        select: { debit: true, kredit: true },
      });

      for (const m of priorMutations) {
        const delta =
          selectedAccount.saldo_normal === 'Debit' ? m.debit - m.kredit : m.kredit - m.debit;
        saldoAwalPeriode += delta;
      }
    }

    // 2. Fetch POSTED mutations within the period ordered chronologically
    const periodDetails = await prisma.jurnalDetail.findMany({
      where: {
        id_coa: selectedAccount.id,
        jurnal: {
          id_organisasi: session.id_organisasi,
          status: 'Posted',
          ...(dateStart && dateEnd ? { tanggal: { gte: dateStart, lte: dateEnd } } : {}),
        },
      },
      include: {
        jurnal: {
          select: {
            id: true,
            nomor_jurnal: true,
            tanggal: true,
            keterangan: true,
            jenis_jurnal: true,
            posted_at: true,
            posted_by: true,
            created_at: true,
          },
        },
      },
      orderBy: [{ jurnal: { tanggal: 'asc' } }, { jurnal: { created_at: 'asc' } }, { id: 'asc' }],
    });

    let runningBalance = saldoAwalPeriode;
    let totalDebit = 0;
    let totalKredit = 0;

    const mutasi = periodDetails.map((d) => {
      totalDebit += d.debit;
      totalKredit += d.kredit;
      const delta =
        selectedAccount.saldo_normal === 'Debit' ? d.debit - d.kredit : d.kredit - d.debit;
      runningBalance = Math.round((runningBalance + delta) * 100) / 100;

      return {
        id: d.id,
        id_jurnal: d.jurnal.id,
        tanggal: d.jurnal.tanggal,
        nomor_jurnal: d.jurnal.nomor_jurnal,
        jenis_jurnal: d.jurnal.jenis_jurnal,
        keterangan: d.keterangan || d.jurnal.keterangan,
        debit: d.debit,
        kredit: d.kredit,
        saldo: runningBalance,
      };
    });

    // Build chart points (start with opening balance, then each mutation or daily aggregate)
    const chartData: Array<{ label: string; saldo: number }> = [
      { label: 'Saldo Awal', saldo: saldoAwalPeriode },
      ...mutasi.map((m) => ({
        label: `${new Date(m.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} (${m.nomor_jurnal.slice(-4)})`,
        saldo: m.saldo,
      })),
    ];

    return NextResponse.json({
      accounts: allAccounts,
      periods,
      selectedAccount,
      mutasi,
      rekap: {
        saldo_awal: saldoAwalPeriode,
        total_debit: Math.round(totalDebit * 100) / 100,
        total_kredit: Math.round(totalKredit * 100) / 100,
        saldo_akhir: runningBalance,
      },
      chartData,
      periodeLabel: {
        month,
        year,
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/buku-besar error:', err);
    return NextResponse.json({ error: 'Gagal memuat data Buku Besar.' }, { status: 500 });
  }
}
