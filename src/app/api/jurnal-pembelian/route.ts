import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// GET: List purchase auto-journals (Draft and Posted) with full source transaction info
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const transaksiId = searchParams.get('transaksiId');

    const where: Record<string, unknown> = {
      id_organisasi: session.id_organisasi,
      OR: [{ jenis_jurnal: 'Pembelian' }, { jenis_jurnal: 'Pembalik' }, { transaksi: { tipe: 'Pembelian' } }],
    };

    if (id) where.id = id;
    if (transaksiId) where.id_transaksi = transaksiId;

    const journals = await prisma.jurnal.findMany({
      where,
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
      orderBy: [{ created_at: 'desc' }],
    });

    return NextResponse.json({ journals });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/jurnal-pembelian error:', err);
    return NextResponse.json({ error: 'Gagal memuat jurnal otomatis pembelian.' }, { status: 500 });
  }
}

// PUT: Update draft notes OR create a Reversing Entry (Jurnal Pembalik) for Posted journals
export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id, catatan, action = 'update_note', alasan_pembalik } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID jurnal wajib disertakan.' }, { status: 400 });
    }

    const jurnal = await prisma.jurnal.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
      include: {
        details: { include: { coa: true } },
        transaksi: true,
      },
    });

    if (!jurnal) {
      return NextResponse.json({ error: 'Jurnal tidak ditemukan.' }, { status: 404 });
    }

    // Reversing entry mechanism for Posted journals (Rule 11.8 & 11.9)
    if (action === 'reverse') {
      if (jurnal.status !== 'Posted') {
        return NextResponse.json(
          { error: 'Jurnal pembalik hanya dapat dibuat untuk jurnal yang sudah berstatus Posted.' },
          { status: 400 }
        );
      }
      if (!alasan_pembalik || !String(alasan_pembalik).trim()) {
        return NextResponse.json(
          { error: 'Alasan pembuatan jurnal pembalik wajib diisi.' },
          { status: 400 }
        );
      }

      const existingReversal = await prisma.jurnal.findFirst({
        where: { id_organisasi: session.id_organisasi, jurnal_asal_id: jurnal.id },
      });
      if (existingReversal) {
        return NextResponse.json(
          { error: `Jurnal ini sudah memiliki jurnal pembalik (${existingReversal.nomor_jurnal}).` },
          { status: 409 }
        );
      }

      const now = new Date();
      const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
      const revNumber = `JRN-REV-${datePart}-${Math.floor(1000 + Math.random() * 9000)}`;

      const reversal = await prisma.$transaction(async (tx) => {
        const rev = await tx.jurnal.create({
          data: {
            id_organisasi: session.id_organisasi,
            id_periode: jurnal.id_periode,
            nomor_jurnal: revNumber,
            tanggal: now,
            keterangan: `Jurnal Pembalik atas ${jurnal.nomor_jurnal}: ${String(alasan_pembalik).trim()}`,
            status: 'Posted',
            jenis_jurnal: 'Pembalik',
            jurnal_asal_id: jurnal.id,
            aturan_jurnal: `Pembalik otomatis dari jurnal ${jurnal.nomor_jurnal}`,
            catatan: String(alasan_pembalik).trim(),
            posted_by: session.nama_lengkap,
            posted_at: now,
            total_debit: jurnal.total_kredit,
            total_kredit: jurnal.total_debit,
          },
        });

        await tx.jurnalDetail.createMany({
          data: jurnal.details.map((d) => ({
            id_jurnal: rev.id,
            id_coa: d.id_coa,
            debit: d.kredit,
            kredit: d.debit,
            keterangan: `Pembalik ${jurnal.nomor_jurnal}`,
          })),
        });

        // Reverse COA balances
        for (const d of jurnal.details) {
          const revDebit = d.kredit;
          const revKredit = d.debit;
          const delta =
            d.coa.saldo_normal === 'Debit' ? revDebit - revKredit : revKredit - revDebit;
          await tx.coa.update({
            where: { id: d.id_coa },
            data: { saldo: { increment: delta } },
          });
        }

        // Rollback inventory stock if reversing a Pembelian journal
        if (jurnal.id_transaksi && jurnal.transaksi?.tipe === 'Pembelian') {
          const trxDetails = await tx.transaksiDetail.findMany({
            where: { id_transaksi: jurnal.id_transaksi, id_barang: { not: null } },
          });
          for (const item of trxDetails) {
            if (!item.id_barang || item.kuantitas <= 0) continue;
            const barang = await tx.barang.findFirst({
              where: { id: item.id_barang, id_organisasi: session.id_organisasi },
            });
            if (barang) {
              const nextStok = Math.max(0, barang.stok - item.kuantitas);
              await tx.barang.update({
                where: { id: barang.id },
                data: { stok: nextStok },
              });
            }
          }
        }

        await recordAuditTrail(tx, {
          id_organisasi: session.id_organisasi,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          aktivitas: 'Buat Jurnal Pembalik',
          objek: rev.nomor_jurnal,
          id_jurnal: rev.id,
          id_transaksi: jurnal.id_transaksi,
          keterangan: `Membuat jurnal pembalik ${rev.nomor_jurnal} atas jurnal ${jurnal.nomor_jurnal}. Alasan: ${String(
            alasan_pembalik
          ).trim()}`,
        });

        return rev;
      });

      return NextResponse.json({
        message: `Jurnal pembalik ${reversal.nomor_jurnal} berhasil dibuat dan diposting.`,
        jurnal: reversal,
      });
    }

    // Rule 11.8: Posted journals CANNOT be edited directly
    if (jurnal.status === 'Posted') {
      return NextResponse.json(
        {
          error:
            'Jurnal yang sudah berstatus Posted tidak boleh diubah secara langsung. Gunakan mekanisme Jurnal Pembalik untuk koreksi.',
        },
        { status: 400 }
      );
    }

    const updated = await prisma.jurnal.update({
      where: { id: jurnal.id },
      data: {
        catatan: catatan !== undefined ? String(catatan).trim() : jurnal.catatan,
      },
    });

    return NextResponse.json({
      message: `Catatan jurnal ${updated.nomor_jurnal} berhasil disimpan sebagai Draft.`,
      jurnal: updated,
    });
  } catch (error: unknown) {
    console.error('PUT /api/jurnal-pembelian error:', error);
    return NextResponse.json({ error: 'Gagal menyimpan catatan jurnal.' }, { status: 500 });
  }
}
