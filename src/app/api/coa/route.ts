import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireActiveSession } from '@/lib/rbac';
import { KelompokAkun, SaldoNormal } from '@/lib/types';

export const dynamic = 'force-dynamic';

// GET: Fetch all Chart of Accounts for current tenant
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const kelompok = searchParams.get('kelompok');
    const search = searchParams.get('search');
    const month = searchParams.get('month'); // '1' - '12' or 'all'
    const year = searchParams.get('year');   // '2026' or 'all'

    // Build filter strictly scoped to current tenant
    const whereClause: {
      id_organisasi: string;
      kelompok_akun?: string;
      OR?: Array<{ [key: string]: { contains: string } }>;
    } = {
      id_organisasi: session.id_organisasi,
    };

    if (kelompok && kelompok !== 'Semua') {
      whereClause.kelompok_akun = kelompok;
    }

    if (search && search.trim() !== '') {
      const q = search.trim();
      whereClause.OR = [
        { kode_akun: { contains: q } },
        { nama_akun: { contains: q } },
      ];
    }

    const accounts = await prisma.coa.findMany({
      where: whereClause,
      orderBy: { kode_akun: 'asc' },
    });

    // Compute period-based balances if year/month filter is provided
    let dateEnd: Date | null = null;

    if (year && year !== 'all') {
      const y = parseInt(year);
      if (month && month !== 'all') {
        const m = parseInt(month) - 1; // 0-indexed
        dateEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
      } else {
        dateEnd = new Date(y, 11, 31, 23, 59, 59, 999);
      }
    }

    // Fetch ONLY POSTED journal details up to dateEnd to calculate dynamic balances
    const journalFilter: {
      jurnal: {
        id_organisasi: string;
        status: string;
        tanggal?: { lte?: Date; gte?: Date };
      };
    } = {
      jurnal: {
        id_organisasi: session.id_organisasi,
        status: 'Posted',
      },
    };

    if (dateEnd) {
      journalFilter.jurnal.tanggal = { lte: dateEnd };
    }

    const journalDetails = await prisma.jurnalDetail.findMany({
      where: journalFilter,
      select: {
        id_coa: true,
        debit: true,
        kredit: true,
      },
    });

    // Aggregate debits and credits by account
    const debitMap: Record<string, number> = {};
    const creditMap: Record<string, number> = {};

    for (const item of journalDetails) {
      debitMap[item.id_coa] = (debitMap[item.id_coa] || 0) + item.debit;
      creditMap[item.id_coa] = (creditMap[item.id_coa] || 0) + item.kredit;
    }

    // Map dynamic balance to each account
    const mappedAccounts = accounts.map((acc) => {
      const totalDebit = debitMap[acc.id] || 0;
      const totalKredit = creditMap[acc.id] || 0;

      let computedSaldo = acc.saldo;
      if (dateEnd || journalDetails.length > 0) {
        if (acc.saldo_normal === 'Debit') {
          computedSaldo = (acc.saldo_awal || 0) + totalDebit - totalKredit;
        } else {
          computedSaldo = (acc.saldo_awal || 0) + totalKredit - totalDebit;
        }
      }

      return {
        ...acc,
        saldo: computedSaldo,
        mutasi_debit: totalDebit,
        mutasi_kredit: totalKredit,
      };
    });

    return NextResponse.json({
      accounts: mappedAccounts,
      periode: {
        month: month || 'all',
        year: year || 'all',
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Fetch COA error:', err);
    return NextResponse.json({ error: 'Gagal mengambil data Bagan Akun.' }, { status: 500 });
  }
}

// POST: Create a new account for current tenant
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { kode_akun, nama_akun, kelompok_akun, saldo_normal, saldo_awal } = body;

    if (
      typeof kode_akun !== 'string' ||
      typeof nama_akun !== 'string' ||
      !kode_akun.trim() ||
      !nama_akun.trim() ||
      !kelompok_akun
    ) {
      return NextResponse.json(
        { error: 'Kolom kode_akun, nama_akun, dan kelompok_akun wajib diisi.' },
        { status: 400 }
      );
    }

    const validKelompok: KelompokAkun[] = ['Aset', 'Liabilitas', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban'];
    if (!validKelompok.includes(kelompok_akun)) {
      return NextResponse.json({ error: 'Kelompok akun tidak valid.' }, { status: 400 });
    }

    // Automatic Debit/Credit Assignment based on accounting standards
    // Aset, Beban, HPP -> DEBIT; Liabilitas, Ekuitas, Pendapatan -> KREDIT
    const autoSaldoNormal: SaldoNormal = ['Aset', 'Beban', 'HPP'].includes(kelompok_akun) ? 'Debit' : 'Kredit';
    const effectiveSaldoNormal: SaldoNormal = saldo_normal === 'Debit' || saldo_normal === 'Kredit' ? saldo_normal : autoSaldoNormal;

    // Reject negative or non-finite initial balance (saldo awal)
    const rawSaldoAwal = saldo_awal === undefined || saldo_awal === null || saldo_awal === '' ? 0 : Number(saldo_awal);
    if (!Number.isFinite(rawSaldoAwal) || rawSaldoAwal < 0) {
      return NextResponse.json({ error: 'Saldo awal harus berupa angka valid (>= 0).' }, { status: 400 });
    }
    const initialBalance = rawSaldoAwal;

    const cleanKode = kode_akun.trim();
    const cleanNama = nama_akun.trim();

    // Check if code already exists IN THIS TENANT
    const existing = await prisma.coa.findUnique({
      where: {
        id_organisasi_kode_akun: {
          id_organisasi: session.id_organisasi,
          kode_akun: cleanKode,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Kode akun "${cleanKode}" sudah digunakan dalam organisasi Anda.` },
        { status: 409 }
      );
    }

    // MULTI-TENANT ISOLATION: insert strictly with session.id_organisasi
    const newAccount = await prisma.coa.create({
      data: {
        id_organisasi: session.id_organisasi,
        kode_akun: cleanKode,
        nama_akun: cleanNama,
        kelompok_akun,
        saldo_normal: effectiveSaldoNormal,
        saldo_awal: initialBalance,
        saldo: initialBalance,
      },
    });

    return NextResponse.json(
      {
        message: `Akun ${newAccount.kode_akun} - ${newAccount.nama_akun} berhasil ditambahkan.`,
        account: newAccount,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Create COA error:', err);
    return NextResponse.json({ error: 'Gagal membuat akun baru.' }, { status: 500 });
  }
}

// PUT: Update an existing account for current tenant
export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const body = await req.json();
    const { id, kode_akun, nama_akun, kelompok_akun, saldo_normal, saldo_awal } = body;

    if (
      !id ||
      typeof kode_akun !== 'string' ||
      typeof nama_akun !== 'string' ||
      !kode_akun.trim() ||
      !nama_akun.trim() ||
      !kelompok_akun
    ) {
      return NextResponse.json({ error: 'Data pembaharuan akun tidak lengkap.' }, { status: 400 });
    }

    const validKelompok: KelompokAkun[] = ['Aset', 'Liabilitas', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban'];
    if (!validKelompok.includes(kelompok_akun)) {
      return NextResponse.json({ error: 'Kelompok akun tidak valid.' }, { status: 400 });
    }

    // Verify account belongs to current tenant
    const target = await prisma.coa.findFirst({
      where: {
        id,
        id_organisasi: session.id_organisasi,
      },
    });

    if (!target) {
      return NextResponse.json({ error: 'Akun tidak ditemukan pada organisasi ini.' }, { status: 404 });
    }

    const cleanKode = kode_akun.trim();
    const cleanNama = nama_akun.trim();

    // Check if new code conflicts with another account in the same tenant
    if (cleanKode !== target.kode_akun) {
      const conflict = await prisma.coa.findUnique({
        where: {
          id_organisasi_kode_akun: {
            id_organisasi: session.id_organisasi,
            kode_akun: cleanKode,
          },
        },
      });

      if (conflict) {
        return NextResponse.json(
          { error: `Kode akun "${cleanKode}" sudah digunakan oleh akun lain.` },
          { status: 409 }
        );
      }
    }

    // Automatic normal balance mapping
    const autoSaldoNormal: SaldoNormal = ['Aset', 'Beban', 'HPP'].includes(kelompok_akun) ? 'Debit' : 'Kredit';
    const effectiveSaldoNormal: SaldoNormal = saldo_normal === 'Debit' || saldo_normal === 'Kredit' ? saldo_normal : autoSaldoNormal;

    const updateData: {
      kode_akun: string;
      nama_akun: string;
      kelompok_akun: string;
      saldo_normal: string;
      saldo_awal?: number;
      saldo?: number;
    } = {
      kode_akun: cleanKode,
      nama_akun: cleanNama,
      kelompok_akun,
      saldo_normal: effectiveSaldoNormal,
    };

    if (saldo_awal !== undefined) {
      const parsedSaldoAwal = saldo_awal === null || saldo_awal === '' ? 0 : Number(saldo_awal);
      if (!Number.isFinite(parsedSaldoAwal) || parsedSaldoAwal < 0) {
        return NextResponse.json({ error: 'Saldo awal harus berupa angka valid (>= 0).' }, { status: 400 });
      }
      updateData.saldo_awal = parsedSaldoAwal;
      // If balance was equal to old initial balance or 0, update current balance too
      if (target.saldo === target.saldo_awal || target.saldo === 0) {
        updateData.saldo = parsedSaldoAwal;
      }
    }

    const updated = await prisma.coa.update({
      where: { id: target.id },
      data: updateData,
    });

    return NextResponse.json({
      message: `Akun ${updated.kode_akun} berhasil diperbarui.`,
      account: updated,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Update COA error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui akun.' }, { status: 500 });
  }
}

// DELETE: Delete an account for current tenant
export async function DELETE(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner', 'Manager']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID akun wajib disertakan.' }, { status: 400 });
    }

    // Verify account belongs to current tenant
    const target = await prisma.coa.findFirst({
      where: {
        id,
        id_organisasi: session.id_organisasi,
      },
    });

    if (!target) {
      return NextResponse.json({ error: 'Akun tidak ditemukan pada organisasi ini.' }, { status: 404 });
    }

    const usedInJournal = await prisma.jurnalDetail.count({
      where: { id_coa: target.id },
    });
    if (usedInJournal > 0) {
      return NextResponse.json(
        { error: 'Akun tidak dapat dihapus karena sudah memiliki histori jurnal.' },
        { status: 400 }
      );
    }

    await prisma.coa.delete({
      where: { id: target.id },
    });

    return NextResponse.json({
      message: `Akun ${target.kode_akun} - ${target.nama_akun} berhasil dihapus.`,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Delete COA error:', err);
    return NextResponse.json({ error: 'Gagal menghapus akun.' }, { status: 500 });
  }
}
