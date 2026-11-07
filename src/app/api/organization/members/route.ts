import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentSession, hashPassword } from '@/lib/auth';
import { CreateMemberDTO } from '@/lib/types';

export const dynamic = 'force-dynamic';

// GET: List all members of the CURRENT tenant organization
export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // MULTI-TENANT ISOLATION: strictly filter by session.id_organisasi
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
        created_at: true,
      },
      orderBy: { created_at: 'asc' },
    });

    return NextResponse.json({ members });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Fetch members error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// POST: Owner creates a new user (Manager or Staff) for their organization
export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // RBAC: Only Owner can create other users
    if (session.role !== 'Owner') {
      return NextResponse.json(
        { error: 'Akses ditolak: Hanya Owner yang dapat menambah pengguna baru.' },
        { status: 403 }
      );
    }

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

    const normalizedUsername = username.trim().toLowerCase();

    // Check unique username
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

    // MULTI-TENANT ENFORCEMENT: Force id_organisasi to session.id_organisasi
    const newMember = await prisma.pengguna.create({
      data: {
        id_organisasi: session.id_organisasi,
        username: normalizedUsername,
        password: hashedPassword,
        nama_lengkap: nama_lengkap.trim(),
        role: role,
      },
      select: {
        id: true,
        id_organisasi: true,
        username: true,
        nama_lengkap: true,
        role: true,
        created_at: true,
      },
    });

    return NextResponse.json(
      {
        message: `Pengguna ${newMember.nama_lengkap} (${newMember.role}) berhasil didaftarkan.`,
        member: newMember,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Create member error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
