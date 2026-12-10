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
    console.error('GET /api/transaksi error:', error);
    return NextResponse.json({ error: 'Gagal memuat data transaksi.' }, { status: 500 });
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
        ? Number(rawTotal.replace(/[^0-9.-]/g, ''))
        : Number(rawTotal);

    if (typeof deskripsi !== 'string' || !deskripsi.trim() || !Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      return NextResponse.json(
        { error: 'Deskripsi dan total nominal transaksi harus bernilai positif dan valid.' },
        { status: 400 }
      );
    }

    if (id_kontak) {
      const kontakOwner = await prisma.kontak.findFirst({
        where: { id: String(id_kontak), id_organisasi: session.id_organisasi },
        select: { id: true },
      });
      if (!kontakOwner) {
        return NextResponse.json({ error: 'Kontak tidak ditemukan pada organisasi Anda.' }, { status: 404 });
      }
    }

    if (Array.isArray(items) && items.length > 0) {
      for (const it of items) {
        const q = it.kuantitas !== undefined ? Number(it.kuantitas) : 1;
        const p = it.harga_satuan !== undefined ? Number(it.harga_satuan) : 0;
        const sub = it.subtotal !== undefined ? Number(it.subtotal) : q * p;
        if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0 || !Number.isFinite(sub) || sub < 0) {
          return NextResponse.json(
            { error: 'Detail item transaksi harus memiliki kuantitas (> 0) dan harga/subtotal valid (>= 0).' },
            { status: 400 }
          );
        }
      }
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
      const hppAcc =
        coaList.find((c) => c.kode_akun === '5-1001') ||
        coaList.find((c) => c.kelompok_akun === 'HPP');
      const defaultInvAcc =
        coaList.find((c) => c.kode_akun === '1-1007') ||
        coaList.find((c) => c.nama_akun.toLowerCase().includes('persediaan')) ||
        coaList.find((c) => c.kode_akun === '1-1004');

      let totalHpp = 0;
      let stokDiperbarui = 0;
      const hppCreditByCoa: Record<string, number> = {};

      if (Array.isArray(items) && items.length > 0) {
        const mappedItems = [];
        for (const it of items as Array<{
          id_barang?: string;
          kode_barang?: string;
          satuan?: string;
          deskripsi_item?: string;
          kuantitas?: number | string;
          harga_satuan?: number | string;
          subtotal?: number | string;
        }>) {
          const rawQ = it.kuantitas !== undefined ? it.kuantitas : 1;
          const q = typeof rawQ === 'number' ? rawQ : parseFloat(String(rawQ).replace(/[^0-9.]/g, '')) || 1;
          const safeQ = isNaN(q) || q < 1 ? 1 : q;
          const rawP = it.harga_satuan !== undefined ? it.harga_satuan : 0;
          const p = typeof rawP === 'number' ? rawP : parseFloat(String(rawP).replace(/[^0-9.]/g, '')) || 0;
          const safeP = isNaN(p) ? 0 : p;
          const rawSub = it.subtotal !== undefined ? it.subtotal : safeQ * safeP;
          const sub = typeof rawSub === 'number' ? rawSub : parseFloat(String(rawSub).replace(/[^0-9.]/g, '')) || safeQ * safeP;

          let matchedBarangId: string | null = null;
          let matchedKode: string | null = it.kode_barang || null;
          let matchedSatuan = (typeof it.satuan === 'string' && it.satuan.trim()) ? it.satuan.trim() : 'Pcs';

          if (effectiveTipe === 'Penjualan' && (it.id_barang || it.kode_barang)) {
            const barang = await tx.barang.findFirst({
              where: {
                id_organisasi: session.id_organisasi,
                ...(it.id_barang ? { id: it.id_barang } : { kode_barang: String(it.kode_barang).trim().toUpperCase() }),
              },
            });
            if (barang) {
              matchedBarangId = barang.id;
              matchedKode = barang.kode_barang;
              matchedSatuan = barang.satuan || matchedSatuan;
              const nextStok = Math.max(0, barang.stok - safeQ);
              await tx.barang.update({
                where: { id: barang.id },
                data: { stok: nextStok },
              });
              stokDiperbarui += 1;
              const itemHpp = Math.round(safeQ * (barang.harga_beli || 0) * 100) / 100;
              if (itemHpp > 0) {
                const resolvedInvAcc =
                  (barang.id_coa_persediaan ? coaList.find((c) => c.id === barang.id_coa_persediaan) : null) ||
                  defaultInvAcc;
                if (resolvedInvAcc) {
                  totalHpp = Math.round((totalHpp + itemHpp) * 100) / 100;
                  hppCreditByCoa[resolvedInvAcc.id] =
                    Math.round(((hppCreditByCoa[resolvedInvAcc.id] || 0) + itemHpp) * 100) / 100;
                }
              }
            }
          }

          mappedItems.push({
            id_transaksi: newTx.id,
            id_barang: matchedBarangId,
            kode_barang: matchedKode,
            deskripsi_item: (it.deskripsi_item || 'Item Penjualan').trim(),
            satuan: matchedSatuan,
            kuantitas: safeQ,
            harga_satuan: safeP,
            subtotal: isNaN(sub) ? safeQ * safeP : sub,
          });
        }

        await tx.transaksiDetail.createMany({ data: mappedItems });
      }

      const canPostHpp =
        effectiveTipe === 'Penjualan' &&
        totalHpp > 0 &&
        Boolean(hppAcc) &&
        Object.keys(hppCreditByCoa).length > 0;
      const journalTotal = canPostHpp ? Math.round((parsedTotal + totalHpp) * 100) / 100 : parsedTotal;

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
          total_debit: journalTotal,
          total_kredit: journalTotal,
        },
      });

      // D. Automated Double-Entry Details (Debit & Kredit)
      const jDetails: Array<{
        id_jurnal: string;
        id_coa: string;
        debit: number;
        kredit: number;
        keterangan: string;
      }> = [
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
      ];

      if (canPostHpp && hppAcc) {
        jDetails.push({
          id_jurnal: newJurnal.id,
          id_coa: hppAcc.id,
          debit: totalHpp,
          kredit: 0,
          keterangan: `HPP Penjualan (${nomor_transaksi})`,
        });
        for (const [coaId, amt] of Object.entries(hppCreditByCoa)) {
          jDetails.push({
            id_jurnal: newJurnal.id,
            id_coa: coaId,
            debit: 0,
            kredit: amt,
            keterangan: `Pengurangan Persediaan (${nomor_transaksi})`,
          });
        }
      }

      await tx.jurnalDetail.createMany({ data: jDetails });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: `Catat ${effectiveTipe}`,
        objek: nomor_transaksi,
        id_transaksi: newTx.id,
        id_jurnal: newJurnal.id,
        keterangan: canPostHpp
          ? `${effectiveTipe} sebesar Rp ${parsedTotal.toLocaleString('id-ID')} (HPP Rp ${totalHpp.toLocaleString('id-ID')}) dicatat & diposting ke jurnal ${nomor_jurnal}.`
          : `${effectiveTipe} sebesar Rp ${parsedTotal.toLocaleString('id-ID')} dicatat & diposting ke jurnal ${nomor_jurnal}.`,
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

      if (canPostHpp && hppAcc) {
        const hppDelta = hppAcc.saldo_normal === 'Debit' ? totalHpp : -totalHpp;
        await tx.coa.update({
          where: { id: hppAcc.id },
          data: { saldo: { increment: hppDelta } },
        });
        for (const [coaId, amt] of Object.entries(hppCreditByCoa)) {
          const targetInvAcc = coaList.find((c) => c.id === coaId);
          if (!targetInvAcc) continue;
          const invDelta = targetInvAcc.saldo_normal === 'Kredit' ? amt : -amt;
          await tx.coa.update({
            where: { id: targetInvAcc.id },
            data: { saldo: { increment: invDelta } },
          });
        }
      }

      return { newTx, newJurnal, hppTercatat: canPostHpp ? totalHpp : 0, stokDiperbarui };
    });

    return NextResponse.json(
      {
        message: 'Transaksi dan jurnal otomatis SAK EMKM berhasil dicatat!',
        transaksi: result.newTx,
        jurnal: result.newJurnal,
        hpp_tercatat: result.hppTercatat,
        stok_diperbarui: result.stokDiperbarui,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error('Create transaction error:', error);
    return NextResponse.json({ error: 'Gagal mencatat transaksi. Periksa kembali data input Anda.' }, { status: 500 });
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

    if (target.jurnal?.status === 'Posted' || target.status_transaksi === 'Diposting' || target.status_transaksi === 'Disetujui') {
      return NextResponse.json(
        { error: 'Transaksi yang sudah berstatus Posted tidak dapat dihapus langsung. Gunakan mekanisme Jurnal Pembalik untuk koreksi.' },
        { status: 400 }
      );
    }

    if (target.tipe === 'Pembelian' && target.status_transaksi === 'Menunggu Validasi') {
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

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Hapus Transaksi Draft',
        objek: target.nomor_transaksi,
        keterangan: `Menghapus transaksi ${target.nomor_transaksi} (${target.tipe}, status ${target.status_transaksi}).`,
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
