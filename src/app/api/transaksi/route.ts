import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// GET: Fetch all transactions for current tenant with details and journal entries
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const month = searchParams.get('month'); // '1' - '12' or 'all'
    const year = searchParams.get('year');   // '2026' or 'all'
    const tipe = searchParams.get('tipe');   // 'Penjualan' | 'Pembelian' | 'Beban' or 'all'

    const whereClause: {
      id_organisasi: string;
      id_pengguna?: string;
      tipe?: string;
      tanggal?: {
        gte?: Date;
        lte?: Date;
      };
    } = {
      id_organisasi: session.id_organisasi,
    };

    if (session.role === 'Staff') {
      whereClause.id_pengguna = session.userId;
    }

    if (tipe && tipe !== 'all') {
      whereClause.tipe = tipe;
    }

    if (year && year !== 'all') {
      const y = parseInt(year);
      if (month && month !== 'all') {
        const m = parseInt(month) - 1; // 0-indexed
        const startDate = new Date(y, m, 1, 0, 0, 0, 0);
        const endDate = new Date(y, m + 1, 0, 23, 59, 59, 999);
        whereClause.tanggal = { gte: startDate, lte: endDate };
      } else {
        const startDate = new Date(y, 0, 1, 0, 0, 0, 0);
        const endDate = new Date(y, 11, 31, 23, 59, 59, 999);
        whereClause.tanggal = { gte: startDate, lte: endDate };
      }
    }

    const transactions = await prisma.transaksi.findMany({
      where: whereClause,
      include: {
        pengguna: {
          select: { nama_lengkap: true, username: true, role: true },
        },
        kontak: {
          select: { nama: true, tipe: true, kontak: true },
        },
        details: true,
        jurnal: {
          include: {
            details: {
              include: {
                coa: {
                  select: { kode_akun: true, nama_akun: true, kelompok_akun: true },
                },
              },
            },
          },
        },
      },
      orderBy: { tanggal: 'desc' },
    });

    return NextResponse.json({ transactions });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

// POST: Real-time transaction input (Kasir / Staff / Owner) + Automated SAK EMKM Journaling
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const {
      tipe = 'Penjualan',
      deskripsi,
      pelanggan,
      id_kontak,
      metode_bayar = 'Tunai',
      total,
      total_bayar,
      catatan,
      items,
      id_coa_debit,
      id_coa_kredit,
    } = body;

    // RBAC: Staff operations are strictly restricted to sales/income entries (Penjualan / Pendapatan)
    const effectiveTipe = session.role === 'Staff' ? 'Penjualan' : (tipe || 'Penjualan');

    const rawTotal = total_bayar !== undefined ? total_bayar : total;
    const parsedTotal =
      typeof rawTotal === 'string'
        ? parseFloat(rawTotal.replace(/[^0-9.]/g, ''))
        : parseFloat(rawTotal);

    if (!deskripsi || isNaN(parsedTotal) || parsedTotal <= 0) {
      return NextResponse.json(
        { error: 'Deskripsi dan total nominal transaksi harus diisi dengan benar.' },
        { status: 400 }
      );
    }

    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const nomor_transaksi = `TRX-${todayStr}-${randomSuffix}`;
    const nomor_jurnal = `JRN-${todayStr}-${randomSuffix}`;

    // 1. Fetch available Chart of Accounts for this tenant
    const coaList = await prisma.coa.findMany({
      where: { id_organisasi: session.id_organisasi },
    });

    if (coaList.length === 0) {
      return NextResponse.json(
        { error: 'Bagan Akun (COA) belum tersedia untuk organisasi Anda. Silakan inisialisasi akun terlebih dahulu.' },
        { status: 400 }
      );
    }

    // 2. Automated SAK EMKM Double-Entry Account Mapping
    // A. Identify Cash/Bank Account (Aset Lancar)
    let kasBankAcc =
      metode_bayar === 'Transfer Bank'
        ? coaList.find((c) => c.kode_akun === '1-1002' || c.nama_akun.toLowerCase().includes('bank'))
        : coaList.find((c) => c.kode_akun === '1-1001' || c.nama_akun.toLowerCase().includes('kas'));

    if (!kasBankAcc) {
      kasBankAcc = coaList.find((c) => c.kelompok_akun === 'Aset') || coaList[0];
    }

    // B. Identify Counterpart Account based on SAK EMKM rules
    let debitAccount = kasBankAcc;
    let creditAccount = kasBankAcc;

    if (effectiveTipe === 'Penjualan') {
      // Sales / Revenue Transaction:
      // DEBIT: Kas / Bank (Bertambah)
      // KREDIT: Pendapatan Usaha (Bertambah)
      const revenueAcc =
        coaList.find((c) => c.kode_akun === '4-1001') ||
        coaList.find((c) => c.kelompok_akun === 'Pendapatan') ||
        coaList[0];

      debitAccount = id_coa_debit ? coaList.find((c) => c.id === id_coa_debit) || kasBankAcc : kasBankAcc;
      creditAccount = id_coa_kredit ? coaList.find((c) => c.id === id_coa_kredit) || revenueAcc : revenueAcc;
    } else if (effectiveTipe === 'Pembelian') {
      // Purchase Transaction (e.g. Supplies, Raw Materials, Inventory):
      // DEBIT: Beban Pokok / Perlengkapan (Bertambah)
      // KREDIT: Kas / Bank (Berkurang)
      const purchaseAcc =
        coaList.find((c) => c.kode_akun === '5-1001') ||
        coaList.find((c) => c.kode_akun === '1-1004') ||
        coaList.find((c) => c.kelompok_akun === 'HPP') ||
        coaList.find((c) => c.kelompok_akun === 'Aset') ||
        coaList[0];

      debitAccount = id_coa_debit ? coaList.find((c) => c.id === id_coa_debit) || purchaseAcc : purchaseAcc;
      creditAccount = id_coa_kredit ? coaList.find((c) => c.id === id_coa_kredit) || kasBankAcc : kasBankAcc;
    } else {
      // Expense / Beban Operasional:
      // DEBIT: Beban Operasional (Bertambah)
      // KREDIT: Kas / Bank (Berkurang)
      const expenseAcc =
        coaList.find((c) => c.kode_akun === '6-1006') ||
        coaList.find((c) => c.kelompok_akun === 'Beban') ||
        coaList[0];

      debitAccount = id_coa_debit ? coaList.find((c) => c.id === id_coa_debit) || expenseAcc : expenseAcc;
      creditAccount = id_coa_kredit ? coaList.find((c) => c.id === id_coa_kredit) || kasBankAcc : kasBankAcc;
    }

    // 3. Atomically save Transaction, Details, Journal, and Journal Details
    const result = await prisma.$transaction(async (tx) => {
      // A. Create Transaksi Header
      const newTx = await tx.transaksi.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_pengguna: session.userId,
          id_kontak: id_kontak || null,
          nomor_transaksi,
          tanggal: today,
          tipe: effectiveTipe,
          deskripsi: deskripsi.trim(),
          catatan: catatan?.trim() || null,
          pelanggan: pelanggan?.trim() || 'Pelanggan Umum',
          metode_bayar,
          total_bayar: parsedTotal,
          total: parsedTotal,
          status_transaksi: 'Diposting',
          id_poster: session.userId,
          tanggal_posting: today,
        },
      });

      // B. Create Transaksi Details if provided (clean numeric parsing)
      if (Array.isArray(items) && items.length > 0) {
        await tx.transaksiDetail.createMany({
          data: items.map((it: { deskripsi_item?: string; kuantitas?: number | string; harga_satuan?: number | string; subtotal?: number | string }) => {
            const rawQ = it.kuantitas !== undefined ? it.kuantitas : 1;
            const q = typeof rawQ === 'number' ? rawQ : parseFloat(String(rawQ).replace(/[^0-9.]/g, '')) || 1;
            const rawP = it.harga_satuan !== undefined ? it.harga_satuan : 0;
            const p = typeof rawP === 'number' ? rawP : parseFloat(String(rawP).replace(/[^0-9.]/g, '')) || 0;
            const rawSub = it.subtotal !== undefined ? it.subtotal : q * p;
            const sub = typeof rawSub === 'number' ? rawSub : parseFloat(String(rawSub).replace(/[^0-9.]/g, '')) || (q * p);
            return {
              id_transaksi: newTx.id,
              deskripsi_item: (it.deskripsi_item || 'Item Penjualan').trim(),
              kuantitas: isNaN(q) || q < 1 ? 1 : q,
              harga_satuan: isNaN(p) ? 0 : p,
              subtotal: isNaN(sub) ? q * p : sub,
            };
          }),
        });
      }

      // C. Automated SAK EMKM Journal Header
      const newJurnal = await tx.jurnal.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_transaksi: newTx.id,
          nomor_jurnal,
          tanggal: today,
          keterangan: `${effectiveTipe} [${nomor_transaksi}]: ${deskripsi.trim()}`,
          status: 'Posted',
          jenis_jurnal: effectiveTipe === 'Penjualan' ? 'Penjualan' : 'Umum',
          posted_by: session.nama_lengkap,
          posted_at: today,
          total_debit: parsedTotal,
          total_kredit: parsedTotal,
        },
      });

      // D. Automated Double-Entry Details (Debit & Kredit)
      await tx.jurnalDetail.createMany({
        data: [
          {
            id_jurnal: newJurnal.id,
            id_coa: debitAccount.id,
            debit: parsedTotal,
            kredit: 0,
            keterangan: `${effectiveTipe} (${metode_bayar})`,
          },
          {
            id_jurnal: newJurnal.id,
            id_coa: creditAccount.id,
            debit: 0,
            kredit: parsedTotal,
            keterangan: `${effectiveTipe}: ${deskripsi.trim()}`,
          },
        ],
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: `Catat ${effectiveTipe}`,
        objek: nomor_transaksi,
        id_transaksi: newTx.id,
        id_jurnal: newJurnal.id,
        keterangan: `${effectiveTipe} sebesar Rp ${parsedTotal.toLocaleString('id-ID')} dicatat & diposting ke jurnal ${nomor_jurnal}.`,
      });

      // E. Update running balances (saldo) in COA
      // For Debit account:
      const debitDelta = debitAccount.saldo_normal === 'Debit' ? parsedTotal : -parsedTotal;
      await tx.coa.update({
        where: { id: debitAccount.id },
        data: { saldo: { increment: debitDelta } },
      });

      // For Credit account:
      const creditDelta = creditAccount.saldo_normal === 'Kredit' ? parsedTotal : -parsedTotal;
      await tx.coa.update({
        where: { id: creditAccount.id },
        data: { saldo: { increment: creditDelta } },
      });

      return { newTx, newJurnal };
    });

    return NextResponse.json(
      {
        message: 'Transaksi dan jurnal otomatis SAK EMKM berhasil dicatat!',
        transaksi: result.newTx,
        jurnal: result.newJurnal,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Create transaction error:', err);
    return NextResponse.json({ error: 'Gagal mencatat transaksi: ' + err }, { status: 500 });
  }
}

// DELETE: Remove transaction, linked journal, and restore COA balances (blocked for posted Pembelian)
export async function DELETE(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager', 'Staff']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID transaksi wajib disertakan.' }, { status: 400 });
    }

    // Verify transaction exists and strictly belongs to current tenant
    const target = await prisma.transaksi.findFirst({
      where: {
        id,
        id_organisasi: session.id_organisasi,
      },
      include: {
        jurnal: {
          include: {
            details: true,
          },
        },
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan pada data usaha Anda.' },
        { status: 404 }
      );
    }

    if (target.tipe === 'Pembelian' && ['Disetujui', 'Diposting', 'Menunggu Validasi'].includes(target.status_transaksi)) {
      return NextResponse.json(
        { error: `Transaksi pembelian berstatus "${target.status_transaksi}" tidak dapat dihapus langsung.` },
        { status: 400 }
      );
    }

    if (session.role === 'Staff' && target.id_pengguna !== session.userId) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin menghapus transaksi milik pengguna lain.' },
        { status: 403 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // Reverse COA balances if linked journal exists
      if (target.jurnal?.details) {
        for (const item of target.jurnal.details) {
          const acc = await tx.coa.findUnique({ where: { id: item.id_coa } });
          if (acc) {
            let delta = 0;
            if (item.debit > 0) {
              delta = acc.saldo_normal === 'Debit' ? -item.debit : item.debit;
            } else if (item.kredit > 0) {
              delta = acc.saldo_normal === 'Kredit' ? -item.kredit : item.kredit;
            }
            await tx.coa.update({
              where: { id: acc.id },
              data: { saldo: { increment: delta } },
            });
          }
        }
      }

      // Delete linked journal if exists
      if (target.jurnal) {
        await tx.jurnal.delete({ where: { id: target.jurnal.id } });
      }

      // Delete transaction
      await tx.transaksi.delete({
        where: { id: target.id },
      });
    });

    return NextResponse.json({
      message: `Transaksi ${target.nomor_transaksi} dan jurnal terkait berhasil dihapus.`,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Delete transaction error:', err);
    return NextResponse.json({ error: 'Gagal menghapus transaksi.' }, { status: 500 });
  }
}
