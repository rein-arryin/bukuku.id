import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { requireActiveSession } from '@/lib/rbac';
import { recordAuditTrail } from '@/lib/audit';
import { CreateMemberDTO, UpdateMemberDTO } from '@/lib/types';

export const dynamic = 'force-dynamic';

// GET: List all members of the CURRENT tenant organization (Owner only)
export async function GET(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner']);
    if (errorResponse || !session) return errorResponse!;

    const members = await prisma.pengguna.findMany({
      where: {
        id_organisasi: session.id_organisasi,
      },
      select: {
        id: true,
        id_organisasi: true,
        username: true,
        nama_lengkap: true,
        role: true,
        is_active: true,
        deleted_at: true,
        created_at: true,
        _count: {
          select: {
            transaksi: true,
            transaksi_validasi: true,
            transaksi_posting: true,
            validasi_history: true,
          },
        },
      },
      orderBy: { created_at: 'asc' },
    });

    const mapped = members.map((m) => ({
      id: m.id,
      id_organisasi: m.id_organisasi,
      username: m.username,
      nama_lengkap: m.nama_lengkap,
      role: m.role,
      is_active: m.is_active,
      deleted_at: m.deleted_at,
      created_at: m.created_at,
      activity_count:
        m._count.transaksi +
        m._count.transaksi_validasi +
        m._count.transaksi_posting +
        m._count.validasi_history,
    }));

    return NextResponse.json({ members: mapped });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Fetch members error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// POST: Owner creates a new user (Manager or Staff) for their organization
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner']);
    if (errorResponse || !session) return errorResponse!;

    const body: CreateMemberDTO = await req.json();
    const { username, password, nama_lengkap, role } = body;

    if (!username || !password || !nama_lengkap || !role) {
      return NextResponse.json(
        { error: 'Semua kolom wajib diisi (username, password, nama_lengkap, role).' },
        { status: 400 }
      );
    }

    if (!['Manager', 'Staff'].includes(role)) {
      return NextResponse.json(
        { error: 'Role anggota baru harus Manager atau Staff.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password minimal harus 6 karakter.' },
        { status: 400 }
      );
    }

    const normalizedUsername = username.trim().toLowerCase();
    if (normalizedUsername.length < 3) {
      return NextResponse.json(
        { error: 'Username minimal harus 3 karakter.' },
        { status: 400 }
      );
    }

    const exists = await prisma.pengguna.findUnique({
      where: { username: normalizedUsername },
    });

    if (exists) {
      return NextResponse.json(
        { error: `Username "${normalizedUsername}" sudah digunakan.` },
        { status: 409 }
      );
    }

    const hashedPassword = await hashPassword(password);

    const newMember = await prisma.$transaction(async (tx) => {
      const created = await tx.pengguna.create({
        data: {
          id_organisasi: session.id_organisasi,
          username: normalizedUsername,
          password: hashedPassword,
          nama_lengkap: nama_lengkap.trim(),
          role,
          is_active: true,
        },
        select: {
          id: true,
          id_organisasi: true,
          username: true,
          nama_lengkap: true,
          role: true,
          is_active: true,
          deleted_at: true,
          created_at: true,
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Tambah Karyawan',
        objek: `@${created.username}`,
        keterangan: `Menambahkan karyawan baru "${created.nama_lengkap}" (@${created.username}) dengan role ${created.role}.`,
      });

      return created;
    });

    return NextResponse.json(
      {
        message: `Karyawan ${newMember.nama_lengkap} (${newMember.role}) berhasil didaftarkan.`,
        member: { ...newMember, activity_count: 0 },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Create member error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// PUT: Owner updates employee info, role, or active status
export async function PUT(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner']);
    if (errorResponse || !session) return errorResponse!;

    const body: UpdateMemberDTO = await req.json();
    const { id, nama_lengkap, username, role, password, is_active } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID karyawan wajib disertakan.' }, { status: 400 });
    }

    const target = await prisma.pengguna.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
    });

    if (!target) {
      return NextResponse.json({ error: 'Karyawan tidak ditemukan pada organisasi Anda.' }, { status: 404 });
    }

    // Protect last active Owner from being demoted or deactivated
    if (target.role === 'Owner') {
      const otherActiveOwners = await prisma.pengguna.count({
        where: {
          id_organisasi: session.id_organisasi,
          role: 'Owner',
          is_active: true,
          deleted_at: null,
          id: { not: target.id },
        },
      });

      if (otherActiveOwners === 0) {
        if ((role && role !== 'Owner') || is_active === false) {
          return NextResponse.json(
            { error: 'Tidak dapat mengubah role atau menonaktifkan satu-satunya Pemilik (Owner) aktif.' },
            { status: 400 }
          );
        }
      }
    }

    if (target.id === session.userId && is_active === false) {
      return NextResponse.json(
        { error: 'Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang digunakan.' },
        { status: 400 }
      );
    }

    if (target.id === session.userId && role && role !== 'Owner') {
      return NextResponse.json(
        { error: 'Anda tidak dapat menurunkan role akun Pemilik yang sedang digunakan.' },
        { status: 400 }
      );
    }

    let normalizedUsername = target.username;
    if (username && username.trim().toLowerCase() !== target.username) {
      normalizedUsername = username.trim().toLowerCase();
      const conflict = await prisma.pengguna.findUnique({ where: { username: normalizedUsername } });
      if (conflict && conflict.id !== target.id) {
        return NextResponse.json(
          { error: `Username "${normalizedUsername}" sudah digunakan oleh akun lain.` },
          { status: 409 }
        );
      }
    }

    let newHashedPassword: string | undefined;
    if (password && password.trim().length > 0) {
      if (password.trim().length < 6) {
        return NextResponse.json({ error: 'Password baru minimal 6 karakter.' }, { status: 400 });
      }
      newHashedPassword = await hashPassword(password.trim());
    }

    const nextRole = role && ['Owner', 'Manager', 'Staff'].includes(role) ? role : target.role;
    const nextActive = is_active !== undefined ? Boolean(is_active) : target.is_active;

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.pengguna.update({
        where: { id: target.id },
        data: {
          nama_lengkap: nama_lengkap ? nama_lengkap.trim() : target.nama_lengkap,
          username: normalizedUsername,
          role: nextRole,
          is_active: nextActive,
          deleted_at: nextActive ? null : target.deleted_at || new Date(),
          ...(newHashedPassword ? { password: newHashedPassword } : {}),
        },
        select: {
          id: true,
          id_organisasi: true,
          username: true,
          nama_lengkap: true,
          role: true,
          is_active: true,
          deleted_at: true,
          created_at: true,
        },
      });

      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Ubah Data Karyawan',
        objek: `@${user.username}`,
        keterangan: `Memperbarui data karyawan "${user.nama_lengkap}" (role: ${user.role}, status: ${
          user.is_active ? 'Aktif' : 'Nonaktif'
        }).`,
      });

      return user;
    });

    return NextResponse.json({
      message: `Data karyawan ${updated.nama_lengkap} berhasil diperbarui.`,
      member: updated,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Update member error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui karyawan.' }, { status: 500 });
  }
}

// DELETE: Owner deletes or soft-deletes (deactivates) an employee
export async function DELETE(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireActiveSession(req, ['Owner']);
    if (errorResponse || !session) return errorResponse!;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const mode = searchParams.get('mode'); // 'deactivate' | 'auto'

    if (!id) {
      return NextResponse.json({ error: 'ID karyawan wajib disertakan.' }, { status: 400 });
    }

    if (id === session.userId) {
      return NextResponse.json(
        { error: 'Tidak dapat menghapus akun Pemilik (Owner) yang sedang aktif digunakan.' },
        { status: 400 }
      );
    }

    const target = await prisma.pengguna.findFirst({
      where: { id, id_organisasi: session.id_organisasi },
      include: {
        _count: {
          select: {
            transaksi: true,
            transaksi_validasi: true,
            transaksi_posting: true,
            validasi_history: true,
            audit_trail: true,
          },
        },
      },
    });

    if (!target) {
      return NextResponse.json({ error: 'Karyawan tidak ditemukan pada organisasi Anda.' }, { status: 404 });
    }

    // Protect last active Owner
    if (target.role === 'Owner') {
      const otherActiveOwners = await prisma.pengguna.count({
        where: {
          id_organisasi: session.id_organisasi,
          role: 'Owner',
          is_active: true,
          deleted_at: null,
          id: { not: target.id },
        },
      });
      if (otherActiveOwners === 0) {
        return NextResponse.json(
          { error: 'Tidak dapat menghapus satu-satunya akun Pemilik (Owner) sistem.' },
          { status: 400 }
        );
      }
    }

    const historyCount =
      target._count.transaksi +
      target._count.transaksi_validasi +
      target._count.transaksi_posting +
      target._count.validasi_history +
      target._count.audit_trail;

    const shouldSoftDelete = historyCount > 0 || mode === 'deactivate';

    if (shouldSoftDelete) {
      const deactivated = await prisma.$transaction(async (tx) => {
        const user = await tx.pengguna.update({
          where: { id: target.id },
          data: {
            is_active: false,
            deleted_at: new Date(),
          },
          select: {
            id: true,
            username: true,
            nama_lengkap: true,
            role: true,
            is_active: true,
            deleted_at: true,
          },
        });

        await recordAuditTrail(tx, {
          id_organisasi: session.id_organisasi,
          id_pengguna: session.userId,
          nama_pengguna: session.nama_lengkap,
          role_pengguna: session.role,
          aktivitas: 'Nonaktifkan Karyawan (Soft Delete)',
          objek: `@${target.username}`,
          keterangan: `Menonaktifkan akun "${target.nama_lengkap}" (@${target.username}, role: ${target.role}). Riwayat ${historyCount} aktivitas & transaksi tetap dipertahankan.`,
        });

        return user;
      });

      return NextResponse.json({
        action: 'soft_deleted',
        message: `Akun ${deactivated.nama_lengkap} memiliki ${historyCount} riwayat aktivitas/transaksi, sehingga dinonaktifkan (soft delete) agar jejak audit dan transaksi historis tetap terjaga.`,
        member: deactivated,
      });
    }

    await prisma.$transaction(async (tx) => {
      await recordAuditTrail(tx, {
        id_organisasi: session.id_organisasi,
        id_pengguna: session.userId,
        nama_pengguna: session.nama_lengkap,
        role_pengguna: session.role,
        aktivitas: 'Hapus Karyawan Permanen',
        objek: `@${target.username}`,
        keterangan: `Menghapus akun karyawan "${target.nama_lengkap}" (@${target.username}, role: ${target.role}) karena belum memiliki riwayat transaksi.`,
      });

      await tx.pengguna.delete({
        where: { id: target.id },
      });
    });

    return NextResponse.json({
      action: 'hard_deleted',
      message: `Karyawan ${target.nama_lengkap} (@${target.username}) berhasil dihapus permanen.`,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Delete member error:', err);
    return NextResponse.json({ error: 'Gagal menghapus karyawan.' }, { status: 500 });
  }
}
