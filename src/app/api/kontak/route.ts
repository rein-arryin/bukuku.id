import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const contacts = await prisma.kontak.findMany({
      where: { id_organisasi: session.id_organisasi },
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
    const session = await getCurrentSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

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
      },
    });

    return NextResponse.json({ message: 'Kontak berhasil dibuat', contact: created }, { status: 201 });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: err }, { status: 500 });
  }
}
