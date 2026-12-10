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

    const periods = await prisma.periodeAkuntansi.findMany({
      where: { id_organisasi: session.id_organisasi },
      orderBy: [{ tahun: 'desc' }, { bulan: 'desc' }],
    });

    return NextResponse.json({ periods });
  } catch (error: unknown) {
    console.error('GET /api/master/periode error:', error);
    return NextResponse.json({ error: 'Gagal memuat data periode akuntansi.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id, status } = body;
    if (!id || !['Terbuka', 'Ditutup'].includes(status)) {
      return NextResponse.json({ error: 'ID periode dan status (Terbuka/Ditutup) wajib valid.' }, { status: 400 });
    }

    const existing = await prisma.periodeAkuntansi.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Periode akuntansi tidak ditemukan.' }, { status: 404 });
    }

    const updated = await prisma.periodeAkuntansi.update({
      where: { id: existing.id },
      data: { status },
    });

    return NextResponse.json({
      message: `Periode ${updated.nama_periode} diubah menjadi ${updated.status}.`,
      period: updated,
    });
  } catch (error: unknown) {
    console.error('PUT /api/master/periode error:', error);
    return NextResponse.json({ error: 'Gagal memperbarui periode akuntansi.' }, { status: 500 });
  }
}
