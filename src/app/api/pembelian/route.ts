import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';
import { computePurchaseTotals } from '@/lib/purchase-engine';
import { PurchaseLineItemInput } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function generateUniquePurchaseNumber(id_organisasi: string): Promise<string> {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const candidate = `PB-${datePart}-${suffix}`;
    const existing = await prisma.transaksi.findFirst({
      where: { id_organisasi, nomor_transaksi: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `PB-${datePart}-${Date.now().toString().slice(-6)}`;
}

// GET: List purchase transactions or return next transaction number preview
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    await ensureOrgMasterDefaults(session.id_organisasi, session.jenis_usaha);

    const { searchParams } = new URL(req.url);
    if (searchParams.get('nextNumber') === 'true') {
      const nextNomor = await generateUniquePurchaseNumber(session.id_organisasi);
      return NextResponse.json({ nomor_transaksi: nextNomor });
    }

    const status = searchParams.get('status');
    const search = searchParams.get('search')?.trim();
    const pemasokId = searchParams.get('pemasok');
    const pembuatId = searchParams.get('pembuat');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const where: Record<string, unknown> = {
      id_organisasi: session.id_organisasi,
      tipe: 'Pembelian',
    };

    // Staff/Kasir only views purchase transactions they created
    if (session.role === 'Staff') {
      where.id_pengguna = session.userId;
    } else if (pembuatId && pembuatId !== 'all') {
      where.id_pengguna = pembuatId;
    }

    if (status && status !== 'all') {
      where.status_transaksi = status;
    }

    if (pemasokId && pemasokId !== 'all') {
      where.id_kontak = pemasokId;
    }

    if (startDate || endDate) {
      const range: Record<string, Date> = {};
      if (startDate) range.gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) range.lte = new Date(`${endDate}T23:59:59.999Z`);
      where.tanggal = range;
    }

    if (search) {
      where.OR = [
        { nomor_transaksi: { contains: search, mode: 'insensitive' } },
        { nomor_faktur: { contains: search, mode: 'insensitive' } },
        { deskripsi: { contains: search, mode: 'insensitive' } },
        { pelanggan: { contains: search, mode: 'insensitive' } },
      ];
    }

    const transactions = await prisma.transaksi.findMany({
      where,
      include: {
        pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        validator: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        poster: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        kontak: { select: { id: true, nama: true, tipe: true, kontak: true, is_active: true } },
        details: { orderBy: { id: 'asc' } },
        dokumen: { orderBy: { created_at: 'desc' } },
        validasi_history: { orderBy: { created_at: 'desc' } },
        jurnal: {
          include: {
            details: {
              include: {
                coa: { select: { id: true, kode_akun: true, nama_akun: true, kelompok_akun: true } },
              },
            },
          },
        },
      },
      orderBy: [{ created_at: 'desc' }],
    });

    return NextResponse.json({ transactions });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/pembelian error:', err);
    return NextResponse.json({ error: 'Gagal memuat transaksi pembelian.' }, { status: 500 });
  }
}

// POST: Create new purchase transaction (Draft or Ajukan Validasi)
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Staff', 'Manager', 'Owner']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const {
      nomor_transaksi: clientNomor,
      nomor_faktur,
      tanggal,
      tanggal_jatuh_tempo,
      id_kontak,
      deskripsi,
      catatan,
      metode_bayar = 'Tunai',
      status_pembayaran = 'Lunas',
      jenis_pembelian,
      biaya_tambahan = 0,
      total_bayar,
      items,
      action = 'draft', // 'draft' | 'submit'
    } = body;

    const isSubmit = action === 'submit';

    if (!nomor_faktur || !String(nomor_faktur).trim()) {
      return NextResponse.json({ error: 'Nomor faktur pembelian wajib diisi.' }, { status: 400 });
    }

    if (!id_kontak) {
      return NextResponse.json({ error: 'Pemasok wajib dipilih.' }, { status: 400 });
    }

    // Verify supplier exists in same organization
    const supplier = await prisma.kontak.findFirst({
      where: { id: id_kontak, id_organisasi: session.id_organisasi, tipe: 'Pemasok' },
    });
    if (!supplier) {
      return NextResponse.json({ error: 'Pemasok tidak ditemukan pada organisasi Anda.' }, { status: 400 });
    }
    if (!supplier.is_active) {
      return NextResponse.json({ error: `Pemasok "${supplier.nama}" sedang berstatus nonaktif.` }, { status: 400 });
    }

    // Check duplicate invoice number (excluding rejected transactions)
    const cleanFaktur = String(nomor_faktur).trim();
    const duplicateInvoice = await prisma.transaksi.findFirst({
      where: {
        id_organisasi: session.id_organisasi,
        nomor_faktur: { equals: cleanFaktur, mode: 'insensitive' },
        status_transaksi: { not: 'Ditolak' },
      },
      select: { nomor_transaksi: true },
    });
    if (duplicateInvoice) {
      return NextResponse.json(
        { error: `Nomor faktur "${cleanFaktur}" sudah digunakan pada transaksi ${duplicateInvoice.nomor_transaksi}.` },
        { status: 409 }
      );
    }

    // Validate & compute line items on server
    const calc = computePurchaseTotals(items as PurchaseLineItemInput[], Number(biaya_tambahan) || 0);
    if (!calc.valid || !calc.result) {
      return NextResponse.json({ error: calc.error || 'Detail barang tidak valid.' }, { status: 400 });
    }

    // Verify all line items link to active registered Barang
    const itemIds = calc.result.items.map((it) => it.id_barang).filter((id): id is string => Boolean(id));
    if (itemIds.length !== calc.result.items.length) {
      return NextResponse.json(
        { error: 'Semua baris barang harus dipilih dari daftar barang yang terdaftar.' },
        { status: 400 }
      );
    }
    const dbItems = await prisma.barang.findMany({
      where: { id_organisasi: session.id_organisasi, id: { in: itemIds } },
    });
    const dbItemMap = new Map(dbItems.map((b) => [b.id, b]));
    for (const row of calc.result.items) {
      const b = row.id_barang ? dbItemMap.get(row.id_barang) : undefined;
      if (!b || !b.is_active) {
        return NextResponse.json(
          { error: `Barang "${row.deskripsi_item}" tidak terdaftar atau berstatus nonaktif.` },
          { status: 400 }
        );
      }
      row.kode_barang = b.kode_barang;
      row.deskripsi_item = b.nama_barang;
    }

    // Unique transaction number
    let nomor_transaksi = clientNomor ? String(clientNomor).trim() : '';
    if (!nomor_transaksi) {
      nomor_transaksi = await generateUniquePurchaseNumber(session.id_organisasi);
    } else {
      const conflictTrx = await prisma.transaksi.findFirst({
        where: { id_organisasi: session.id_organisasi, nomor_transaksi },
      });
      if (conflictTrx) {
        nomor_transaksi = await generateUniquePurchaseNumber(session.id_organisasi);
      }
    }

    const trxDate = tanggal ? new Date(tanggal) : new Date();
    const dueDate = tanggal_jatuh_tempo ? new Date(tanggal_jatuh_tempo) : null;
    const effectiveJenisPembelian =
      jenis_pembelian || (status_pembayaran === 'Belum Lunas' || metode_bayar === 'Kredit' ? 'Kredit' : 'Tunai');

    const effectivePaid =
      status_pembayaran === 'Lunas'
        ? calc.result.total
        : status_pembayaran === 'Belum Lunas'
        ? 0
        : Math.min(calc.result.total, Math.max(0, Number(total_bayar) || 0));

    const nextStatus = isSubmit ? 'Menunggu Validasi' : 'Draft';
    const descText =
      (deskripsi && String(deskripsi).trim()) ||
      `Pembelian dari ${supplier.nama} (${calc.result.items.length} jenis barang)`;

    const created = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_pengguna: session.userId,
          id_kontak: supplier.id,
          nomor_transaksi,
          nomor_faktur: cleanFaktur,
          tanggal: trxDate,
          tanggal_jatuh_tempo: dueDate,
          tipe: 'Pembelian',
          deskripsi: descText,
          catatan: catatan ? String(catatan).trim() : null,
          pelanggan: supplier.nama,
          metode_bayar,
          status_pembayaran,
          jenis_pembelian: effectiveJenisPembelian,
          subtotal_sebelum_diskon: calc.result!.subtotal_sebelum_diskon,
          total_diskon: calc.result!.total_diskon,
          total_pajak: calc.result!.total_pajak,
          biaya_tambahan: calc.result!.biaya_tambahan,
          total_bayar: effectivePaid,
          total: calc.result!.total,
          status_transaksi: nextStatus,
          tanggal_pengajuan: isSubmit ? new Date() : null,
          details: {
            create: calc.result!.items,
          },
        },
        include: {
          details: true,
          dokumen: true,
          kontak: true,
          pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        },
      });

      await tx.validasiHistory.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_transaksi: trx.id,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          tindakan: isSubmit ? 'Diajukan' : 'Dibuat',
          catatan: isSubmit
            ? 'Transaksi pembelian dibuat dan langsung diajukan untuk validasi.'
            : 'Transaksi pembelian disimpan sebagai Draft.',
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: isSubmit ? 'Ajukan Validasi Pembelian' : 'Buat Draft Pembelian',
        objek: trx.nomor_transaksi,
        id_transaksi: trx.id,
        keterangan: `${
          isSubmit ? 'Mengajukan' : 'Menyimpan draft'
        } transaksi pembelian ${trx.nomor_transaksi} (Faktur: ${cleanFaktur}, Pemasok: ${
          supplier.nama
        }, Total: Rp ${trx.total.toLocaleString('id-ID')}).`,
      });

      return trx;
    });

    return NextResponse.json(
      {
        message: isSubmit
          ? `Transaksi ${created.nomor_transaksi} berhasil diajukan untuk validasi.`
          : `Draft transaksi ${created.nomor_transaksi} berhasil disimpan.`,
        transaksi: created,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('POST /api/pembelian error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan transaksi pembelian.' }, { status: 500 });
  }
}

// PUT: Update Draft or Returned purchase transaction (and optionally submit for validation)
export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Staff', 'Manager', 'Owner']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const {
      id,
      nomor_faktur,
      tanggal,
      tanggal_jatuh_tempo,
      id_kontak,
      deskripsi,
      catatan,
      metode_bayar = 'Tunai',
      status_pembayaran = 'Lunas',
      jenis_pembelian,
      biaya_tambahan = 0,
      total_bayar,
      items,
      action = 'draft', // 'draft' | 'submit'
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID transaksi wajib disertakan.' }, { status: 400 });
    }

    const existing = await prisma.transaksi.findFirst({
      where: { id, id_organisasi: session.id_organisasi, tipe: 'Pembelian' },
      include: { dokumen: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Transaksi pembelian tidak ditemukan.' }, { status: 404 });
    }

    // RBAC: Staff may only edit their own transactions
    if (session.role === 'Staff' && existing.id_pengguna !== session.userId) {
      return NextResponse.json(
        { error: 'Anda tidak dapat mengubah transaksi yang dibuat pengguna lain.' },
        { status: 403 }
      );
    }

    // Lifecycle guard: Kasir/user may ONLY edit Draft or Dikembalikan untuk Perbaikan
    if (!['Draft', 'Dikembalikan untuk Perbaikan'].includes(existing.status_transaksi)) {
      return NextResponse.json(
        {
          error: `Transaksi berstatus "${existing.status_transaksi}" tidak dapat diubah. Hanya transaksi Draft atau Dikembalikan untuk Perbaikan yang dapat diedit.`,
        },
        { status: 400 }
      );
    }

    const isSubmit = action === 'submit';

    if (!nomor_faktur || !String(nomor_faktur).trim()) {
      return NextResponse.json({ error: 'Nomor faktur pembelian wajib diisi.' }, { status: 400 });
    }
    if (!id_kontak) {
      return NextResponse.json({ error: 'Pemasok wajib dipilih.' }, { status: 400 });
    }

    const supplier = await prisma.kontak.findFirst({
      where: { id: id_kontak, id_organisasi: session.id_organisasi, tipe: 'Pemasok' },
    });
    if (!supplier || !supplier.is_active) {
      return NextResponse.json({ error: 'Pemasok tidak valid atau sedang nonaktif.' }, { status: 400 });
    }

    const cleanFaktur = String(nomor_faktur).trim();
    const duplicateInvoice = await prisma.transaksi.findFirst({
      where: {
        id_organisasi: session.id_organisasi,
        id: { not: existing.id },
        nomor_faktur: { equals: cleanFaktur, mode: 'insensitive' },
        status_transaksi: { not: 'Ditolak' },
      },
      select: { nomor_transaksi: true },
    });
    if (duplicateInvoice) {
      return NextResponse.json(
        { error: `Nomor faktur "${cleanFaktur}" sudah dipakai oleh transaksi ${duplicateInvoice.nomor_transaksi}.` },
        { status: 409 }
      );
    }

    const calc = computePurchaseTotals(items as PurchaseLineItemInput[], Number(biaya_tambahan) || 0);
    if (!calc.valid || !calc.result) {
      return NextResponse.json({ error: calc.error || 'Detail barang tidak valid.' }, { status: 400 });
    }

    const itemIds = calc.result.items.map((it) => it.id_barang).filter((bid): bid is string => Boolean(bid));
    if (itemIds.length !== calc.result.items.length) {
      return NextResponse.json(
        { error: 'Semua baris barang harus dipilih dari daftar barang terdaftar.' },
        { status: 400 }
      );
    }
    const dbItems = await prisma.barang.findMany({
      where: { id_organisasi: session.id_organisasi, id: { in: itemIds } },
    });
    const dbItemMap = new Map(dbItems.map((b) => [b.id, b]));
    for (const row of calc.result.items) {
      const b = row.id_barang ? dbItemMap.get(row.id_barang) : undefined;
      if (!b || !b.is_active) {
        return NextResponse.json(
          { error: `Barang "${row.deskripsi_item}" tidak terdaftar atau berstatus nonaktif.` },
          { status: 400 }
        );
      }
      row.kode_barang = b.kode_barang;
      row.deskripsi_item = b.nama_barang;
    }

    const trxDate = tanggal ? new Date(tanggal) : existing.tanggal;
    const dueDate = tanggal_jatuh_tempo ? new Date(tanggal_jatuh_tempo) : null;
    const effectiveJenisPembelian =
      jenis_pembelian || (status_pembayaran === 'Belum Lunas' || metode_bayar === 'Kredit' ? 'Kredit' : 'Tunai');

    const effectivePaid =
      status_pembayaran === 'Lunas'
        ? calc.result.total
        : status_pembayaran === 'Belum Lunas'
        ? 0
        : Math.min(calc.result.total, Math.max(0, Number(total_bayar) || 0));

    const nextStatus = isSubmit ? 'Menunggu Validasi' : existing.status_transaksi;
    const descText =
      (deskripsi && String(deskripsi).trim()) ||
      `Pembelian dari ${supplier.nama} (${calc.result.items.length} jenis barang)`;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.transaksiDetail.deleteMany({ where: { id_transaksi: existing.id } });

      const trx = await tx.transaksi.update({
        where: { id: existing.id },
        data: {
          id_kontak: supplier.id,
          nomor_faktur: cleanFaktur,
          tanggal: trxDate,
          tanggal_jatuh_tempo: dueDate,
          deskripsi: descText,
          catatan: catatan ? String(catatan).trim() : null,
          pelanggan: supplier.nama,
          metode_bayar,
          status_pembayaran,
          jenis_pembelian: effectiveJenisPembelian,
          subtotal_sebelum_diskon: calc.result!.subtotal_sebelum_diskon,
          total_diskon: calc.result!.total_diskon,
          total_pajak: calc.result!.total_pajak,
          biaya_tambahan: calc.result!.biaya_tambahan,
          total_bayar: effectivePaid,
          total: calc.result!.total,
          status_transaksi: nextStatus,
          tanggal_pengajuan: isSubmit ? new Date() : existing.tanggal_pengajuan,
          details: {
            create: calc.result!.items,
          },
        },
        include: {
          details: true,
          dokumen: true,
          kontak: true,
          pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        },
      });

      await tx.validasiHistory.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_transaksi: trx.id,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          tindakan: isSubmit ? 'Diajukan' : 'Diperbarui',
          catatan: isSubmit
            ? existing.status_transaksi === 'Dikembalikan untuk Perbaikan'
              ? 'Transaksi diperbaiki dan diajukan ulang untuk validasi.'
              : 'Transaksi diajukan untuk validasi.'
            : 'Perubahan draft transaksi disimpan.',
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: isSubmit ? 'Ajukan Ulang Validasi Pembelian' : 'Perbarui Draft Pembelian',
        objek: trx.nomor_transaksi,
        id_transaksi: trx.id,
        keterangan: `${isSubmit ? 'Mengajukan' : 'Memperbarui'} transaksi pembelian ${trx.nomor_transaksi} (Faktur: ${cleanFaktur}, Total: Rp ${trx.total.toLocaleString('id-ID')}).`,
      });

      return trx;
    });

    return NextResponse.json({
      message: isSubmit
        ? `Transaksi ${updated.nomor_transaksi} berhasil diajukan untuk validasi.`
        : `Perubahan pada ${updated.nomor_transaksi} berhasil disimpan.`,
      transaksi: updated,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('PUT /api/pembelian error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui transaksi pembelian.' }, { status: 500 });
  }
}

// DELETE: Only allow deleting unsubmitted Draft purchase transactions
export async function DELETE(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Staff', 'Manager', 'Owner']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID transaksi wajib disertakan.' }, { status: 400 });

    const existing = await prisma.transaksi.findFirst({
      where: { id, id_organisasi: session.id_organisasi, tipe: 'Pembelian' },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
    }
    if (session.role === 'Staff' && existing.id_pengguna !== session.userId) {
      return NextResponse.json({ error: 'Anda tidak memiliki izin menghapus transaksi ini.' }, { status: 403 });
    }
    if (existing.status_transaksi !== 'Draft') {
      return NextResponse.json(
        { error: 'Hanya transaksi berstatus Draft yang dapat dihapus.' },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Hapus Draft Pembelian',
        objek: existing.nomor_transaksi,
        keterangan: `Menghapus draft transaksi pembelian ${existing.nomor_transaksi}.`,
      });
      await tx.transaksi.delete({ where: { id: existing.id } });
    });

    return NextResponse.json({ message: `Draft ${existing.nomor_transaksi} berhasil dihapus.` });
  } catch (error: unknown) {
    console.error('DELETE /api/pembelian error:', error);
    return NextResponse.json({ error: 'Gagal menghapus draft transaksi pembelian.' }, { status: 500 });
  }
}
