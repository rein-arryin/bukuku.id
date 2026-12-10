import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';
import { runPrePostingChecks } from '@/lib/purchase-engine';

export const dynamic = 'force-dynamic';

// GET: List journals for posting page + pre-posting checks for selected journal
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    const journals = await prisma.jurnal.findMany({
      where: {
        id_organisasi: session.id_organisasi,
        OR: [{ jenis_jurnal: 'Pembelian' }, { transaksi: { tipe: 'Pembelian' } }],
      },
      include: {
        periode: true,
        details: {
          include: {
            coa: {
              select: {
                id: true,
                kode_akun: true,
                nama_akun: true,
                kelompok_akun: true,
                saldo_normal: true,
              },
            },
          },
          orderBy: [{ debit: 'desc' }, { id: 'asc' }],
        },
        transaksi: {
          include: {
            pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
            validator: { select: { id: true, nama_lengkap: true, username: true, role: true } },
            poster: { select: { id: true, nama_lengkap: true, username: true, role: true } },
            kontak: true,
            details: true,
            dokumen: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
    });

    let preCheck = null;
    const targetId = id || journals.find((j) => j.status === 'Draft')?.id || journals[0]?.id;
    if (targetId) {
      preCheck = await runPrePostingChecks(prisma, session.id_organisasi, targetId);
    }

    return NextResponse.json({ journals, selectedId: targetId || null, preCheck });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/posting-jurnal error:', err);
    return NextResponse.json({ error: 'Gagal memuat data posting jurnal.' }, { status: 500 });
  }
}

// POST: Execute final journal posting atomically
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id_jurnal, catatan } = body;

    if (!id_jurnal) {
      return NextResponse.json({ error: 'ID jurnal wajib disertakan.' }, { status: 400 });
    }

    const existingJurnal = await prisma.jurnal.findFirst({
      where: { id: id_jurnal, id_organisasi: session.id_organisasi },
      include: {
        details: { include: { coa: true } },
        transaksi: { include: { details: true } },
      },
    });

    if (!existingJurnal) {
      return NextResponse.json({ error: 'Jurnal tidak ditemukan.' }, { status: 404 });
    }

    if (existingJurnal.status === 'Posted' || existingJurnal.transaksi?.status_transaksi === 'Diposting') {
      return NextResponse.json(
        { error: `Jurnal ${existingJurnal.nomor_jurnal} sudah pernah diposting sebelumnya (double posting dicegah).` },
        { status: 409 }
      );
    }

    const preCheck = await runPrePostingChecks(prisma, session.id_organisasi, existingJurnal.id);
    if (!preCheck.allValid) {
      const failed = preCheck.checks.filter((c) => c.status === 'Invalid').map((c) => `${c.label}: ${c.reason}`);
      return NextResponse.json(
        {
          error: 'Posting ditolak: Terdapat pemeriksaan akhir yang berstatus INVALID.',
          failedChecks: failed,
          preCheck,
        },
        { status: 422 }
      );
    }

    const totalDebit = Math.round(existingJurnal.details.reduce((s, d) => s + d.debit, 0) * 100) / 100;
    const totalKredit = Math.round(existingJurnal.details.reduce((s, d) => s + d.kredit, 0) * 100) / 100;
    if (totalDebit <= 0 || Math.abs(totalDebit - totalKredit) >= 0.01) {
      return NextResponse.json(
        { error: 'Total debit dan kredit tidak seimbang sehingga tidak dapat diposting.' },
        { status: 422 }
      );
    }

    const now = new Date();

    const posted = await prisma.$transaction(async (tx) => {
      // Concurrency / double-posting lock check inside transaction
      const freshJurnal = await tx.jurnal.findUnique({ where: { id: existingJurnal.id } });
      if (!freshJurnal || freshJurnal.status === 'Posted') {
        throw new Error('ALREADY_POSTED');
      }

      const updatedJurnal = await tx.jurnal.update({
        where: { id: existingJurnal.id },
        data: {
          status: 'Posted',
          posted_by: session.nama_lengkap,
          posted_at: now,
          total_debit: totalDebit,
          total_kredit: totalKredit,
          ...(catatan ? { catatan: String(catatan).trim() } : {}),
        },
      });

      if (existingJurnal.transaksi) {
        await tx.transaksi.update({
          where: { id: existingJurnal.transaksi.id },
          data: {
            status_transaksi: 'Diposting',
            id_poster: session.userId,
            tanggal_posting: now,
          },
        });

        // Update stock for registered items
        for (const item of existingJurnal.transaksi.details) {
          if (item.id_barang && item.kuantitas > 0) {
            await tx.barang.update({
              where: { id: item.id_barang },
              data: { stok: { increment: item.kuantitas } },
            });
          }
        }

        await tx.validasiHistory.create({
          data: {
            id_organisasi: session.id_organisasi,
            id_transaksi: existingJurnal.transaksi.id,
            id_pengguna: session.userId,
            nama_pengguna: session.nama_lengkap,
            role_pengguna: session.role,
            tindakan: 'Diposting',
            catatan: `Jurnal ${updatedJurnal.nomor_jurnal} diposting ke Buku Besar & Laporan Keuangan.`,
            hasil_cek_sistem: JSON.parse(JSON.stringify(preCheck.checks)),
          },
        });
      }

      // Update COA running balances atomically
      for (const line of existingJurnal.details) {
        const delta =
          line.coa.saldo_normal === 'Debit'
            ? line.debit - line.kredit
            : line.kredit - line.debit;
        await tx.coa.update({
          where: { id: line.id_coa },
          data: { saldo: { increment: delta } },
        });
      }

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Posting Jurnal Pembelian',
        objek: updatedJurnal.nomor_jurnal,
        id_transaksi: existingJurnal.id_transaksi,
        id_jurnal: updatedJurnal.id,
        keterangan: `Memposting jurnal ${updatedJurnal.nomor_jurnal} (Transaksi: ${
          existingJurnal.transaksi?.nomor_transaksi || '-'
        }, Debit/Kredit: Rp ${totalDebit.toLocaleString('id-ID')}) ke Buku Besar.`,
      });

      return updatedJurnal;
    });

    return NextResponse.json({
      message: `Jurnal ${posted.nomor_jurnal} berhasil diposting ke Buku Besar dan memperbarui saldo akun serta laporan keuangan!`,
      jurnal: posted,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    if (err === 'ALREADY_POSTED') {
      return NextResponse.json(
        { error: 'Jurnal sudah diposting sebelumnya (double posting dicegah).' },
        { status: 409 }
      );
    }
    console.error('POST /api/posting-jurnal error:', err);
    return NextResponse.json({ error: 'Gagal memposting jurnal. Silakan coba lagi.' }, { status: 500 });
  }
}
