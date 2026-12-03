import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const tipe = searchParams.get('tipe');
    const activeOnly = searchParams.get('activeOnly') === 'true';

    const where: {
      id_organisasi: string;
      tipe?: string;
      is_active?: boolean;
    } = {
      id_organisasi: session.id_organisasi,
    };

    if (tipe) where.tipe = tipe;
    if (activeOnly) where.is_active = true;

    const contacts = await prisma.kontak.findMany({
      where,
      orderBy: { nama: 'asc' },
    });

    return NextResponse.json({ contacts });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { tipe, nama, kontak, alamat } = body;

    if (!tipe || !nama) {
      return NextResponse.json({ error: 'Tipe dan nama kontak wajib diisi.' }, { status: 400 });
    }

    const created = await prisma.kontak.create({
      data: {
        id_organisasi: session.id_organisasi,
        tipe,
        nama: nama.trim(),
        kontak: kontak?.trim() || null,
        alamat: alamat?.trim() || null,
        is_active: true,
      },
    });

    return NextResponse.json({ message: 'Kontak berhasil dibuat', contact: created }, { status: 201 });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id, nama, kontak, alamat, is_active } = body;
    if (!id) return NextResponse.json({ error: 'ID kontak wajib disertakan.' }, { status: 400 });

    const existing = await prisma.kontak.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
    });
    if (!existing) return NextResponse.json({ error: 'Kontak tidak ditemukan.' }, { status: 404 });

    const updated = await prisma.kontak.update({
      where: { id: existing.id },
      data: {
        nama: nama !== undefined ? String(nama).trim() : existing.nama,
        kontak: kontak !== undefined ? (kontak ? String(kontak).trim() : null) : existing.kontak,
        alamat: alamat !== undefined ? (alamat ? String(alamat).trim() : null) : existing.alamat,
        is_active: is_active !== undefined ? Boolean(is_active) : existing.is_active,
      },
    });

    return NextResponse.json({ message: 'Kontak berhasil diperbarui.', contact: updated });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
