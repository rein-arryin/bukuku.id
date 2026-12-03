import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const { session, errorResponse } = await requireActiveSession(req);
    if (errorResponse || !session) return errorResponse!;

    const doc = await prisma.dokumenTransaksi.findFirst({
      where: {
        id: context.params.id,
        id_organisasi: session.id_organisasi,
      },
      include: {
        transaksi: { select: { id_pengguna: true } },
      },
    });

    if (!doc) {
      return NextResponse.json({ error: 'Dokumen tidak ditemukan.' }, { status: 404 });
    }

    if (session.role === 'Staff' && doc.transaksi.id_pengguna !== session.userId) {
      return NextResponse.json({ error: 'Akses dokumen ditolak.' }, { status: 403 });
    }

    const absPath = path.resolve(process.cwd(), doc.file_path);
    const uploadsRoot = path.resolve(process.cwd(), 'uploads');
    if (!absPath.startsWith(uploadsRoot)) {
      return NextResponse.json({ error: 'Path dokumen tidak valid.' }, { status: 400 });
    }

    const fileBuffer = await fs.readFile(absPath);
    const safeFilename = doc.nama_file.replace(/["\r\n]/g, '_');

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': doc.mime_type,
        'Content-Disposition': `inline; filename="${safeFilename}"`,
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Gagal membuka dokumen: ' + err }, { status: 500 });
  }
}
