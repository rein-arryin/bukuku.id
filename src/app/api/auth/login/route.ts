import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword, signTenantToken, SESSION_COOKIE_NAME, isRequestSecure } from '@/lib/auth';
import { LoginDTO, UserRole, JenisUsaha } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body: LoginDTO = await req.json();
    const { username, password } = body;

    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return NextResponse.json(
        { error: 'Username dan password wajib diisi.' },
        { status: 400 }
      );
    }

    const normalizedUsername = username.trim().toLowerCase();

    // 1. Fetch user with their Organization
    const user = await prisma.pengguna.findUnique({
      where: { username: normalizedUsername },
      include: {
        organisasi: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Username atau password tidak cocok.' },
        { status: 401 }
      );
    }

    // 2. Verify password with bcrypt BEFORE revealing account status
    const isPasswordValid = await verifyPassword(password, user.password);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'Username atau password tidak cocok.' },
        { status: 401 }
      );
    }

    if (!user.is_active || user.deleted_at) {
      return NextResponse.json(
        { error: 'Akun karyawan Anda telah dinonaktifkan. Hubungi Pemilik (Owner) usaha.' },
        { status: 403 }
      );
    }

    // 3. Issue JWT Token containing full tenant context
    const token = await signTenantToken({
      userId: user.id,
      id_organisasi: user.id_organisasi,
      username: user.username,
      nama_lengkap: user.nama_lengkap,
      role: user.role as UserRole,
      nama_usaha: user.organisasi.nama_usaha,
      jenis_usaha: user.organisasi.jenis_usaha as JenisUsaha,
    });

    // 4. Set secure session cookie
    const response = NextResponse.json(
      {
        message: 'Login berhasil!',
        organisasi: {
          id: user.organisasi.id,
          nama_usaha: user.organisasi.nama_usaha,
          jenis_usaha: user.organisasi.jenis_usaha,
          alamat: user.organisasi.alamat,
        },
        pengguna: {
          id: user.id,
          username: user.username,
          nama_lengkap: user.nama_lengkap,
          role: user.role,
        },
      },
      { status: 200 }
    );

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isRequestSecure(req),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (error: unknown) {
    const err = error instanceof Error ? error.message : 'Unknown error';
    console.error('Login API Error:', err);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada server saat login.' },
      { status: 500 }
    );
  }
}
