import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

type PeriodType = 'harian' | 'mingguan' | 'bulanan';

interface ChartBucket {
  key: string;
  label: string;
  pendapatan: number;
  hpp: number;
  beban: number;
  total_biaya: number;
  laba_bersih: number;
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function formatDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday as week start
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const periodParam = searchParams.get('period') || 'bulanan';
    const period: PeriodType =
      periodParam === 'harian' || periodParam === 'mingguan' || periodParam === 'bulanan'
        ? periodParam
        : 'bulanan';

    const now = new Date();
    const yearParam = parseInt(searchParams.get('year') || String(now.getFullYear()), 10);
    const targetYear = isNaN(yearParam) ? now.getFullYear() : yearParam;

    let rangeStart: Date;
    let rangeEnd: Date;
    const buckets: ChartBucket[] = [];
    const bucketMap = new Map<string, ChartBucket>();

    if (period === 'harian') {
      // Last 14 days including today
      rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13, 0, 0, 0, 0);

      for (let i = 0; i < 14; i++) {
        const d = new Date(rangeStart);
        d.setDate(rangeStart.getDate() + i);
        const key = formatDayKey(d);
        const label = `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
        const bucket: ChartBucket = {
          key,
          label,
          pendapatan: 0,
          hpp: 0,
          beban: 0,
          total_biaya: 0,
          laba_bersih: 0,
        };
        buckets.push(bucket);
        bucketMap.set(key, bucket);
      }
    } else if (period === 'mingguan') {
      // Last 8 weeks including current week
      const currentMonday = getMonday(now);
      rangeStart = new Date(currentMonday);
      rangeStart.setDate(currentMonday.getDate() - 7 * 7);
      rangeEnd = new Date(currentMonday);
      rangeEnd.setDate(currentMonday.getDate() + 6);
      rangeEnd.setHours(23, 59, 59, 999);

      for (let i = 0; i < 8; i++) {
        const weekStart = new Date(rangeStart);
        weekStart.setDate(rangeStart.getDate() + i * 7);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);

        const key = formatDayKey(weekStart);
        const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
        const label = sameMonth
          ? `${weekStart.getDate()}-${weekEnd.getDate()} ${MONTH_SHORT[weekEnd.getMonth()]}`
          : `${weekStart.getDate()} ${MONTH_SHORT[weekStart.getMonth()]}-${weekEnd.getDate()} ${MONTH_SHORT[weekEnd.getMonth()]}`;

        const bucket: ChartBucket = {
          key,
          label,
          pendapatan: 0,
          hpp: 0,
          beban: 0,
          total_biaya: 0,
          laba_bersih: 0,
        };
        buckets.push(bucket);
        bucketMap.set(key, bucket);
      }
    } else {
      // Bulanan: 12 months in targetYear
      rangeStart = new Date(targetYear, 0, 1, 0, 0, 0, 0);
      rangeEnd = new Date(targetYear, 11, 31, 23, 59, 59, 999);

      for (let m = 0; m < 12; m++) {
        const key = `${targetYear}-${String(m + 1).padStart(2, '0')}`;
        const bucket: ChartBucket = {
          key,
          label: MONTH_SHORT[m],
          pendapatan: 0,
          hpp: 0,
          beban: 0,
          total_biaya: 0,
          laba_bersih: 0,
        };
        buckets.push(bucket);
        bucketMap.set(key, bucket);
      }
    }

    const journals = await prisma.jurnal.findMany({
      where: {
        id_organisasi: session.id_organisasi,
        status: 'Posted',
        tanggal: {
          gte: rangeStart,
          lte: rangeEnd,
        },
      },
      include: {
        details: {
          include: {
            coa: {
              select: {
                kelompok_akun: true,
              },
            },
          },
        },
      },
    });

    for (const j of journals) {
      const tgl = new Date(j.tanggal);
      let key = '';
      if (period === 'harian') {
        key = formatDayKey(tgl);
      } else if (period === 'mingguan') {
        key = formatDayKey(getMonday(tgl));
      } else {
        key = `${tgl.getFullYear()}-${String(tgl.getMonth() + 1).padStart(2, '0')}`;
      }

      const bucket = bucketMap.get(key);
      if (!bucket) continue;

      for (const d of j.details) {
        const kelompok = d.coa?.kelompok_akun;
        if (kelompok === 'Pendapatan') {
          bucket.pendapatan += d.kredit - d.debit;
        } else if (kelompok === 'HPP') {
          bucket.hpp += d.debit - d.kredit;
        } else if (kelompok === 'Beban') {
          bucket.beban += d.debit - d.kredit;
        }
      }
    }

    let totalPendapatan = 0;
    let totalHpp = 0;
    let totalBeban = 0;

    for (const b of buckets) {
      b.total_biaya = b.hpp + b.beban;
      b.laba_bersih = b.pendapatan - b.total_biaya;
      totalPendapatan += b.pendapatan;
      totalHpp += b.hpp;
      totalBeban += b.beban;
    }

    return NextResponse.json({
      period,
      year: targetYear,
      series: buckets,
      summary: {
        total_pendapatan: totalPendapatan,
        total_hpp: totalHpp,
        total_beban: totalBeban,
        total_biaya: totalHpp + totalBeban,
        laba_bersih: totalPendapatan - totalHpp - totalBeban,
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('P&L chart error:', err);
    return NextResponse.json(
      { error: 'Gagal memuat grafik laba rugi.' },
      { status: 500 }
    );
  }
}
