import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';
import { runPurchaseSystemChecks } from '@/lib/purchase-engine';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';

export const dynamic = 'force-dynamic';

// GET: Fetch full purchase transaction details + live 8 backend system checks + journal preview
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    await ensureOrgMasterDefaults(session.id_organisasi, session.jenis_usaha);

    const { id } = await context.params;
    const trx = await prisma.transaksi.findFirst({
      where: {
        id,
        id_organisasi: session.id_organisasi,
        tipe: 'Pembelian',
      },
      include: {
        pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        validator: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        poster: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        kontak: true,
        details: { include: { barang: true }, orderBy: { id: 'asc' } },
        dokumen: { orderBy: { created_at: 'desc' } },
        validasi_history: { orderBy: { created_at: 'desc' } },
        jurnal: {
          include: {
            details: { include: { coa: true } },
          },
        },
      },
    });

    if (!trx) {
      return NextResponse.json({ error: 'Transaksi pembelian tidak ditemukan.' }, { status: 404 });
    }

    const systemCheck = await runPurchaseSystemChecks(prisma, session.id_organisasi, trx.id);

    return NextResponse.json({
      transaksi: trx,
      systemCheck,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/validasi/[id] error:', err);
    return NextResponse.json({ error: 'Gagal memuat detail pemeriksaan transaksi.' }, { status: 500 });
  }
}

// POST: Manager / Owner executes validation decision ('return' | 'reject' | 'approve')
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { id } = await context.params;

    const body = await req.json();
    const { tindakan, catatan } = body as {
      tindakan: 'return' | 'reject' | 'approve';
      catatan?: string;
    };

    if (!['return', 'reject', 'approve'].includes(tindakan)) {
      return NextResponse.json({ error: 'Tindakan validasi tidak valid.' }, { status: 400 });
    }

    const cleanNote = catatan ? String(catatan).trim() : '';

    if ((tindakan === 'return' || tindakan === 'reject') && !cleanNote) {
      return NextResponse.json(
        {
          error:
            tindakan === 'return'
              ? 'Catatan perbaikan wajib diisi saat mengembalikan transaksi ke kasir.'
              : 'Alasan penolakan wajib diisi saat menolak transaksi.',
        },
        { status: 400 }
      );
    }

    const trx = await prisma.transaksi.findFirst({
      where: {
        id,
        id_organisasi: session.id_organisasi,
        tipe: 'Pembelian',
      },
      include: {
        jurnal: true,
      },
    });

    if (!trx) {
      return NextResponse.json({ error: 'Transaksi pembelian tidak ditemukan.' }, { status: 404 });
    }

    if (trx.status_transaksi === 'Diposting') {
      return NextResponse.json(
        { error: 'Transaksi sudah diposting ke buku besar dan tidak dapat divalidasi ulang.' },
        { status: 409 }
      );
    }

    if (trx.status_transaksi === 'Ditolak') {
      return NextResponse.json(
        { error: 'Transaksi yang sudah ditolak secara permanen tidak dapat diproses ulang.' },
        { status: 409 }
      );
    }

    if (trx.status_transaksi !== 'Menunggu Validasi' && !(tindakan !== 'approve' && trx.status_transaksi === 'Disetujui')) {
      return NextResponse.json(
        {
          error: `Transaksi berstatus "${trx.status_transaksi}" tidak dalam antrean Menunggu Validasi.`,
        },
        { status: 400 }
      );
    }

    // Backend enforcement for APPROVE: run all 8 automated checks
    const checkResult = await runPurchaseSystemChecks(prisma, session.id_organisasi, trx.id);

    if (tindakan === 'approve') {
      if (!checkResult.allValid || !checkResult.journalPreview) {
        const failedReasons = checkResult.checks
          .filter((c) => c.status === 'Invalid')
          .map((c) => `${c.label}: ${c.reason}`);

        return NextResponse.json(
          {
            error: 'Persetujuan ditolak oleh sistem: Masih terdapat pemeriksaan wajib yang berstatus INVALID.',
            failedChecks: failedReasons,
            systemCheck: checkResult,
          },
          { status: 422 }
        );
      }

      const now = new Date();
      const trxDate = new Date(trx.tanggal);
      const periode = await prisma.periodeAkuntansi.findUnique({
        where: {
          id_organisasi_bulan_tahun: {
            id_organisasi: session.id_organisasi,
            bulan: trxDate.getMonth() + 1,
            tahun: trxDate.getFullYear(),
          },
        },
      });

      const approvedResult = await prisma.$transaction(async (tx) => {
        // Double-check inside transaction that status hasn't changed concurrently
        const fresh = await tx.transaksi.findUnique({ where: { id: trx.id } });
        if (!fresh || fresh.status_transaksi !== 'Menunggu Validasi') {
          throw new Error('STATUS_CONFLICT');
        }

        const updatedTrx = await tx.transaksi.update({
          where: { id: trx.id },
          data: {
            status_transaksi: 'Disetujui',
            id_validator: session.userId,
            tanggal_validasi: now,
            catatan_validasi: cleanNote || 'Disetujui untuk pembentukan jurnal otomatis dan posting.',
          },
        });

        // Create or replace Draft Purchase Journal (NOT Posted yet!)
        const jDatePart = now.toISOString().slice(0, 10).replace(/-/g, '');
        const nomor_jurnal =
          trx.jurnal?.nomor_jurnal || `JRN-PB-${jDatePart}-${Math.floor(1000 + Math.random() * 9000)}`;

        let jurnal;
        if (trx.jurnal) {
          await tx.jurnalDetail.deleteMany({ where: { id_jurnal: trx.jurnal.id } });
          jurnal = await tx.jurnal.update({
            where: { id: trx.jurnal.id },
            data: {
              id_periode: periode?.id ?? null,
              tanggal: trx.tanggal,
              keterangan: `Pembelian [${trx.nomor_transaksi}] - Faktur ${trx.nomor_faktur || '-'} (${trx.pelanggan || 'Pemasok'})`,
              status: 'Draft',
              jenis_jurnal: 'Pembelian',
              aturan_jurnal: checkResult.journalPreview!.aturan_jurnal,
              catatan: cleanNote || null,
              total_debit: checkResult.journalPreview!.total_debit,
              total_kredit: checkResult.journalPreview!.total_kredit,
            },
          });
        } else {
          jurnal = await tx.jurnal.create({
            data: {
              id_organisasi: session.id_organisasi,
              id_transaksi: trx.id,
              id_periode: periode?.id ?? null,
              nomor_jurnal,
              tanggal: trx.tanggal,
              keterangan: `Pembelian [${trx.nomor_transaksi}] - Faktur ${trx.nomor_faktur || '-'} (${trx.pelanggan || 'Pemasok'})`,
              status: 'Draft',
              jenis_jurnal: 'Pembelian',
              aturan_jurnal: checkResult.journalPreview!.aturan_jurnal,
              catatan: cleanNote || null,
              total_debit: checkResult.journalPreview!.total_debit,
              total_kredit: checkResult.journalPreview!.total_kredit,
            },
          });
        }

        await tx.jurnalDetail.createMany({
          data: checkResult.journalPreview!.lines.map((line) => ({
            id_jurnal: jurnal.id,
            id_coa: line.id_coa,
            debit: line.debit,
            kredit: line.kredit,
            keterangan: line.keterangan,
          })),
        });

        await tx.validasiHistory.create({
          data: {
            id_organisasi: session.id_organisasi,
            id_transaksi: trx.id,
            id_pengguna: session.userId,
            nama_pengguna: session.nama_lengkap,
            role_pengguna: session.role,
            tindakan: 'Disetujui',
            catatan: cleanNote || 'Seluruh pemeriksaan sistem VALID. Jurnal otomatis Draft dibentuk.',
            hasil_cek_sistem: JSON.parse(JSON.stringify(checkResult.checks)),
          },
        });

        await recordAuditTrail(tx, {
          id_organisasi: session.id_organisasi,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          aktivitas: 'Setujui Transaksi Pembelian',
          objek: trx.nomor_transaksi,
          id_transaksi: trx.id,
          id_jurnal: jurnal.id,
          keterangan: `Menyetujui transaksi ${trx.nomor_transaksi} dan membentuk jurnal otomatis Draft (${jurnal.nomor_jurnal}).`,
        });

        return { updatedTrx, jurnal };
      });

      return NextResponse.json({
        message: `Transaksi ${trx.nomor_transaksi} disetujui! Jurnal otomatis (${approvedResult.jurnal.nomor_jurnal}) berstatus Draft siap untuk proses posting.`,
        transaksi: approvedResult.updatedTrx,
        jurnal: approvedResult.jurnal,
      });
    }

    // RETURN or REJECT
    const nextStatus = tindakan === 'return' ? 'Dikembalikan untuk Perbaikan' : 'Ditolak';
    const historyAction = tindakan === 'return' ? 'Dikembalikan untuk Perbaikan' : 'Ditolak';
    const auditAction = tindakan === 'return' ? 'Kembalikan Transaksi Pembelian' : 'Tolak Transaksi Pembelian';

    const updated = await prisma.$transaction(async (tx) => {
      const updatedTrx = await tx.transaksi.update({
        where: { id: trx.id },
        data: {
          status_transaksi: nextStatus,
          id_validator: session.userId,
          tanggal_validasi: new Date(),
          catatan_validasi: cleanNote,
        },
      });

      await tx.validasiHistory.create({
        data: {
          id_organisasi: session.id_organisasi,
          id_transaksi: trx.id,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          tindakan: historyAction,
          catatan: cleanNote,
          hasil_cek_sistem: JSON.parse(JSON.stringify(checkResult.checks)),
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: auditAction,
        objek: trx.nomor_transaksi,
        id_transaksi: trx.id,
        keterangan: `${
          tindakan === 'return' ? 'Mengembalikan' : 'Menolak permanen'
        } transaksi ${trx.nomor_transaksi}. Alasan: ${cleanNote}`,
      });

      return updatedTrx;
    });

    return NextResponse.json({
      message:
        tindakan === 'return'
          ? `Transaksi ${trx.nomor_transaksi} dikembalikan ke kasir untuk perbaikan.`
          : `Transaksi ${trx.nomor_transaksi} ditolak.`,
      transaksi: updated,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    if (err === 'STATUS_CONFLICT') {
      return NextResponse.json(
        { error: 'Transaksi sudah diproses oleh pengguna lain (double submission dicegah).' },
        { status: 409 }
      );
    }
    console.error('POST /api/validasi/[id] error:', err);
    return NextResponse.json({ error: 'Gagal memproses validasi transaksi.' }, { status: 500 });
  }
}
