import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

function detectFileSignature(buf: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  if (buf.length < 4) return null;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return 'application/pdf';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  return null;
}

function extForMime(mime: string): string {
  switch (mime) {
    case 'application/pdf':
      return '.pdf';
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    default:
      return '';
  }
}

// POST: Upload supporting document linked to a purchase transaction
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Staff', 'Manager', 'Owner']);
    if (errorResponse || !session) return errorResponse!;

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const id_transaksi = formData.get('id_transaksi') as string | null;
    const jenis_dokumen = (formData.get('jenis_dokumen') as string | null) || 'Faktur Pembelian';
    const replaceId = formData.get('replace_id') as string | null;

    if (!file || !id_transaksi) {
      return NextResponse.json(
        { error: 'File dokumen dan ID transaksi wajib disertakan.' },
        { status: 400 }
      );
    }

    const trx = await prisma.transaksi.findFirst({
      where: { id: id_transaksi, id_organisasi: session.id_organisasi },
    });

    if (!trx) {
      return NextResponse.json({ error: 'Transaksi tidak ditemukan pada organisasi Anda.' }, { status: 404 });
    }

    if (session.role === 'Staff' && trx.id_pengguna !== session.userId) {
      return NextResponse.json({ error: 'Anda tidak berhak mengunggah dokumen pada transaksi ini.' }, { status: 403 });
    }

    if (!['Draft', 'Dikembalikan untuk Perbaikan'].includes(trx.status_transaksi)) {
      return NextResponse.json(
        { error: 'Dokumen hanya dapat diunggah atau diubah saat transaksi berstatus Draft atau Dikembalikan untuk Perbaikan.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'Ukuran file tidak valid atau melebihi batas maksimal 5 MB.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Format file tidak didukung. Hanya menerima PDF, JPG, JPEG, atau PNG.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Server-side magic byte verification
    const detectedMime = detectFileSignature(buffer);
    if (!detectedMime || !ALLOWED_MIME_TYPES.includes(detectedMime)) {
      return NextResponse.json(
        { error: 'Isi file tidak cocok dengan format PDF, JPG/JPEG, atau PNG yang sah.' },
        { status: 400 }
      );
    }

    const safeExt = extForMime(detectedMime);
    const orgDir = path.join(process.cwd(), 'uploads', session.id_organisasi);
    await fs.mkdir(orgDir, { recursive: true });

    const storedName = `${crypto.randomUUID()}${safeExt}`;
    const relativePath = path.join('uploads', session.id_organisasi, storedName);
    const absolutePath = path.join(process.cwd(), relativePath);

    await fs.writeFile(absolutePath, buffer);

    // If replacing an existing document, clean up old file
    if (replaceId) {
      const oldDoc = await prisma.dokumenTransaksi.findFirst({
        where: { id: replaceId, id_transaksi: trx.id, id_organisasi: session.id_organisasi },
      });
      if (oldDoc) {
        const oldAbs = path.join(process.cwd(), oldDoc.file_path);
        await fs.unlink(oldAbs).catch(() => {});
        await prisma.dokumenTransaksi.delete({ where: { id: oldDoc.id } });
      }
    }

    const createdDoc = await prisma.$transaction(async (tx) => {
      const doc = await tx.dokumenTransaksi.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_transaksi: trx.id,
          jenis_dokumen,
          nama_file: file.name.slice(0, 180),
          mime_type: detectedMime,
          ukuran_file: buffer.length,
          file_path: relativePath,
          uploaded_by: session.nama_lengkap,
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: replaceId ? 'Ganti Dokumen Pendukung' : 'Upload Dokumen Pendukung',
        objek: trx.nomor_transaksi,
        id_transaksi: trx.id,
        keterangan: `Mengunggah dokumen "${doc.nama_file}" (${jenis_dokumen}) untuk transaksi ${trx.nomor_transaksi}.`,
      });

      return doc;
    });

    return NextResponse.json(
      {
        message: `Dokumen "${createdDoc.nama_file}" berhasil diunggah.`,
        dokumen: createdDoc,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Upload document error:', err);
    return NextResponse.json({ error: 'Gagal mengunggah dokumen. Silakan coba lagi.' }, { status: 500 });
  }
}

// DELETE: Remove a supporting document before submission
export async function DELETE(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Staff', 'Manager', 'Owner']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID dokumen wajib disertakan.' }, { status: 400 });
    }

    const doc = await prisma.dokumenTransaksi.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
      include: { transaksi: true },
    });

    if (!doc) {
      return NextResponse.json({ error: 'Dokumen tidak ditemukan.' }, { status: 404 });
    }

    if (session.role === 'Staff' && doc.transaksi.id_pengguna !== session.userId) {
      return NextResponse.json({ error: 'Anda tidak berhak menghapus dokumen ini.' }, { status: 403 });
    }

    if (!['Draft', 'Dikembalikan untuk Perbaikan'].includes(doc.transaksi.status_transaksi)) {
      return NextResponse.json(
        { error: 'Dokumen tidak dapat dihapus setelah transaksi diajukan atau disetujui.' },
        { status: 400 }
      );
    }

    const absPath = path.join(process.cwd(), doc.file_path);
    await fs.unlink(absPath).catch(() => {});

    await prisma.$transaction(async (tx) => {
      await tx.dokumenTransaksi.delete({ where: { id: doc.id } });
      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Hapus Dokumen Pendukung',
        objek: doc.transaksi.nomor_transaksi,
        id_transaksi: doc.id_transaksi,
        keterangan: `Menghapus dokumen "${doc.nama_file}" dari transaksi ${doc.transaksi.nomor_transaksi}.`,
      });
    });

    return NextResponse.json({ message: `Dokumen "${doc.nama_file}" berhasil dihapus.` });
  } catch (error: unknown) {
    console.error('DELETE /api/dokumen error:', error);
    return NextResponse.json({ error: 'Gagal menghapus dokumen.' }, { status: 500 });
  }
}
