import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    await ensureOrgMasterDefaults(session.id_organisasi, session.jenis_usaha);

    const { searchParams } = new URL(req.url);
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const items = await prisma.barang.findMany({
      where: {
        id_organisasi: session.id_organisasi,
        ...(activeOnly ? { is_active: true } : {}),
      },
      orderBy: { kode_barang: 'asc' },
    });

    const units = await prisma.satuan.findMany({
      where: { id_organisasi: session.id_organisasi },
      orderBy: { nama_satuan: 'asc' },
    });

    const taxes = await prisma.pajak.findMany({
      where: { id_organisasi: session.id_organisasi },
      orderBy: { tarif_persen: 'asc' },
    });

    return NextResponse.json({ items, units, taxes });
  } catch (error: unknown) {
    console.error('GET /api/master/barang error:', error);
    return NextResponse.json({ error: 'Gagal memuat data barang.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { kode_barang, nama_barang, satuan = 'Pcs', harga_beli = 0 } = body;

    if (typeof kode_barang !== 'string' || !kode_barang.trim() || typeof nama_barang !== 'string' || !nama_barang.trim()) {
      return NextResponse.json({ error: 'Kode barang dan nama barang wajib diisi.' }, { status: 400 });
    }
    const parsedHarga = harga_beli !== undefined ? Number(harga_beli) : 0;
    if (!Number.isFinite(parsedHarga) || parsedHarga < 0) {
      return NextResponse.json({ error: 'Harga beli tidak valid atau bernilai negatif.' }, { status: 400 });
    }

    const cleanKode = String(kode_barang).trim().toUpperCase();
    const exists = await prisma.barang.findUnique({
      where: {
        id_organisasi_kode_barang: {
          id_organisasi: session.id_organisasi,
          kode_barang: cleanKode,
        },
      },
    });
    if (exists) {
      return NextResponse.json({ error: `Kode barang "${cleanKode}" sudah terdaftar.` }, { status: 409 });
    }

    const created = await prisma.barang.create({
      data: {
        id_organisasi: session.id_organisasi,
        kode_barang: cleanKode,
        nama_barang: String(nama_barang).trim(),
        satuan: String(satuan).trim() || 'Pcs',
        harga_beli: parsedHarga,
        is_active: true,
      },
    });

    return NextResponse.json({ message: 'Barang berhasil ditambahkan.', item: created }, { status: 201 });
  } catch (error: unknown) {
    console.error('POST /api/master/barang error:', error);
    return NextResponse.json({ error: 'Gagal menambahkan data barang.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id, nama_barang, satuan, harga_beli, is_active } = body;
    if (!id) return NextResponse.json({ error: 'ID barang wajib diisi.' }, { status: 400 });

    const existing = await prisma.barang.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
    });
    if (!existing) return NextResponse.json({ error: 'Barang tidak ditemukan.' }, { status: 404 });

    if (harga_beli !== undefined) {
      const parsedHarga = Number(harga_beli);
      if (!Number.isFinite(parsedHarga) || parsedHarga < 0) {
        return NextResponse.json({ error: 'Harga beli tidak valid atau bernilai negatif.' }, { status: 400 });
      }
    }

    const updated = await prisma.barang.update({
      where: { id: existing.id },
      data: {
        nama_barang: typeof nama_barang === 'string' && nama_barang.trim() ? nama_barang.trim() : existing.nama_barang,
        satuan: typeof satuan === 'string' && satuan.trim() ? satuan.trim() : existing.satuan,
        harga_beli: harga_beli !== undefined ? Number(harga_beli) : existing.harga_beli,
        is_active: is_active !== undefined ? Boolean(is_active) : existing.is_active,
      },
    });

    return NextResponse.json({ message: 'Data barang berhasil diperbarui.', item: updated });
  } catch (error: unknown) {
    console.error('PUT /api/master/barang error:', error);
    return NextResponse.json({ error: 'Gagal memperbarui data barang.' }, { status: 500 });
  }
}
