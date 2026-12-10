import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

// GET: Read-only Audit Trail logs and Purchase Transaction lifecycle timelines
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const preset = searchParams.get('preset') || 'month'; // 'today' | 'week' | 'month' | 'year' | 'custom' | 'all'
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const search = searchParams.get('search')?.trim();
    const aktivitas = searchParams.get('aktivitas');

    const now = new Date();
    let gte: Date | undefined;
    let lte: Date | undefined;

    if (preset === 'today') {
      gte = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      lte = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (preset === 'week') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      gte = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0, 0);
      lte = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (preset === 'month') {
      gte = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      lte = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (preset === 'year') {
      gte = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      lte = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    } else if (preset === 'custom') {
      if (startDate) {
        gte = new Date(`${startDate}T00:00:00.000Z`);
        if (isNaN(gte.getTime())) {
          return NextResponse.json({ error: 'Format startDate tidak valid.' }, { status: 400 });
        }
      }
      if (endDate) {
        lte = new Date(`${endDate}T23:59:59.999Z`);
        if (isNaN(lte.getTime())) {
          return NextResponse.json({ error: 'Format endDate tidak valid.' }, { status: 400 });
        }
      }
    }

    const logWhere: Record<string, unknown> = {
      id_organisasi: session.id_organisasi,
    };
    if (gte || lte) {
      logWhere.created_at = {
        ...(gte ? { gte } : {}),
        ...(lte ? { lte } : {}),
      };
    }
    if (aktivitas && aktivitas !== 'all') {
      logWhere.aktivitas = aktivitas;
    }
    if (search) {
      logWhere.OR = [
        { nama_pengguna: { contains: search, mode: 'insensitive' } },
        { aktivitas: { contains: search, mode: 'insensitive' } },
        { objek: { contains: search, mode: 'insensitive' } },
        { keterangan: { contains: search, mode: 'insensitive' } },
      ];
    }

    const logs = await prisma.auditTrail.findMany({
      where: logWhere,
      orderBy: { created_at: 'desc' },
      take: 300,
    });

    // Purchase transaction timelines with approval history
    const trxWhere: Record<string, unknown> = {
      id_organisasi: session.id_organisasi,
      tipe: 'Pembelian',
    };
    if (gte || lte) {
      trxWhere.created_at = {
        ...(gte ? { gte } : {}),
        ...(lte ? { lte } : {}),
      };
    }
    if (search) {
      trxWhere.OR = [
        { nomor_transaksi: { contains: search, mode: 'insensitive' } },
        { nomor_faktur: { contains: search, mode: 'insensitive' } },
        { pelanggan: { contains: search, mode: 'insensitive' } },
      ];
    }

    const timelines = await prisma.transaksi.findMany({
      where: trxWhere,
      include: {
        pengguna: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        validator: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        poster: { select: { id: true, nama_lengkap: true, username: true, role: true } },
        kontak: { select: { nama: true } },
        jurnal: {
          select: {
            id: true,
            nomor_jurnal: true,
            status: true,
            created_at: true,
            posted_at: true,
            posted_by: true,
          },
        },
        validasi_history: {
          orderBy: { created_at: 'asc' },
        },
        audit_trail: {
          orderBy: { created_at: 'asc' },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });

    return NextResponse.json({ logs, timelines });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('GET /api/audit-trail error:', err);
    return NextResponse.json({ error: 'Gagal memuat Audit Trail.' }, { status: 500 });
  }
}
