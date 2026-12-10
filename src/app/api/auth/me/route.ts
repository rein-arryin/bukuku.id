import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSession, isRequestSecure } from '@/lib/auth';
import { SESSION_COOKIE_NAME } from '@/lib/jwt';
import { prisma } from '@/lib/prisma';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';
import { JenisUsaha } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentSession(req);

    // If no session found in cookie, clear cookie to break any potential redirect loops
    if (!session || !session.userId || !session.id_organisasi) {
      const response = NextResponse.json(
        { authenticated: false, error: 'Sesi tidak ditemukan atau kedaluwarsa.' },
        { status: 401 }
      );
      response.cookies.set({
        name: SESSION_COOKIE_NAME,
        value: '',
        expires: new Date(0),
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: isRequestSecure(req),
      });
      return response;
    }

    // Fetch user and organization from database with safe error handling
    let user = null;
    try {
      user = await prisma.pengguna.findUnique({
        where: { id: session.userId },
        include: { organisasi: true },
      });
    } catch (dbError) {
      console.error('Database query error in /api/auth/me:', dbError);
      return NextResponse.json(
        {
          authenticated: false,
          error: 'Layanan database sedang tidak tersedia. Silakan coba lagi.',
        },
        { status: 503 }
      );
    }

    // If user no longer exists in DB (e.g. database was reset or re-seeded)
    // We MUST clear the stale JWT cookie so middleware will not bounce the user back to /dashboard!
    if (!user || !user.organisasi || !user.is_active || user.deleted_at) {
      const response = NextResponse.json(
        { authenticated: false, error: 'Akun tidak ditemukan atau telah dinonaktifkan.' },
        { status: 401 }
      );
      response.cookies.set({
        name: SESSION_COOKIE_NAME,
        value: '',
        expires: new Date(0),
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: isRequestSecure(req),
      });
      return response;
    }

    await ensureOrgMasterDefaults(user.id_organisasi, user.organisasi.jenis_usaha as JenisUsaha);

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        id_organisasi: user.id_organisasi,
        username: user.username,
        nama_lengkap: user.nama_lengkap,
        role: user.role,
      },
      organisasi: {
        id: user.organisasi.id,
        nama_usaha: user.organisasi.nama_usaha,
        jenis_usaha: user.organisasi.jenis_usaha,
        alamat: user.organisasi.alamat,
      },
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Me API critical error:', err);
    return NextResponse.json(
      { authenticated: false, error: 'Terjadi kesalahan sistem saat memverifikasi sesi.' },
      { status: 500 }
    );
  }
}
