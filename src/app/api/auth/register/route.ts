import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, signTenantToken, SESSION_COOKIE_NAME, isRequestSecure } from '@/lib/auth';
import { JenisUsaha, RegisterDTO } from '@/lib/types';
import { getCoaTemplateForBusinessType, DEFAULT_TAXES, DEFAULT_UNITS } from '@/lib/coa-templates';
import { ensureOrgMasterDefaults } from '@/lib/master-defaults';

export async function POST(req: NextRequest) {
  try {
    const body: RegisterDTO = await req.json();
    const { nama_usaha, jenis_usaha, alamat, nama_lengkap, username, password } = body;

    // 1. Validation
    if (!nama_usaha || !jenis_usaha || !nama_lengkap || !username || !password) {
      return NextResponse.json(
        { error: 'Semua kolom wajib diisi (nama_usaha, jenis_usaha, nama_lengkap, username, password).' },
        { status: 400 }
      );
    }

    const validJenisUsaha: JenisUsaha[] = ['Jasa', 'Dagang', 'Manufaktur'];
    if (!validJenisUsaha.includes(jenis_usaha)) {
      return NextResponse.json(
        { error: 'Jenis usaha tidak valid. Pilihan: Jasa, Dagang, Manufaktur.' },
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

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password minimal harus 6 karakter.' },
        { status: 400 }
      );
    }

    // 2. Check if username is already taken
    const existingUser = await prisma.pengguna.findUnique({
      where: { username: normalizedUsername },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: `Username "${normalizedUsername}" sudah digunakan. Silakan gunakan username lain.` },
        { status: 409 }
      );
    }

    // 3. Hash password
    const hashedPassword = await hashPassword(password);

    // 4. Retrieve automated COA template based on business type
    const coaTemplates = getCoaTemplateForBusinessType(jenis_usaha);

    // 5. Atomic Multi-Tenant Transaction:
    // Create Organisasi, Owner User, AND Seed COA + default taxes/units
    const result = await prisma.$transaction(async (tx) => {
      // A. Create Organisasi
      const org = await tx.organisasi.create({
        data: {
          nama_usaha: nama_usaha.trim(),
          jenis_usaha: jenis_usaha,
          alamat: alamat?.trim() || null,
        },
      });

      // B. Create Owner User
      const user = await tx.pengguna.create({
        data: {
          id_organisasi: org.id,
          username: normalizedUsername,
          password: hashedPassword,
          nama_lengkap: nama_lengkap.trim(),
          role: 'Owner', // First registered user is automatically the Owner
        },
      });

      // C. Automated Seed of Chart of Accounts (COA) for this tenant
      await tx.coa.createMany({
        data: coaTemplates.map((item) => ({
          id_organisasi: org.id,
          kode_akun: item.kode_akun,
          nama_akun: item.nama_akun,
          kelompok_akun: item.kelompok_akun,
          saldo_normal: item.saldo_normal,
          saldo_awal: item.saldo_awal ?? 0.0, // Initial balance starts at 0
          saldo: 0.0, // Rule: All generated accounts must have initial balance of 0
        })),
      });

      // D. Automated Seed of Default Taxes for this tenant
      await tx.pajak.createMany({
        data: DEFAULT_TAXES.map((tax) => ({
          id_organisasi: org.id,
          nama_pajak: tax.nama_pajak,
          tarif_persen: tax.tarif_persen,
        })),
      });

      // E. Automated Seed of Default Units for this tenant
      await tx.satuan.createMany({
        data: DEFAULT_UNITS.map((unit) => ({
          id_organisasi: org.id,
          nama_satuan: unit.nama_satuan,
        })),
      });

      return { org, user, coaCount: coaTemplates.length };
    });

    await ensureOrgMasterDefaults(result.org.id, jenis_usaha);

    // 6. Create signed JWT session with tenant context
    const token = await signTenantToken({
      userId: result.user.id,
      id_organisasi: result.org.id,
      username: result.user.username,
      nama_lengkap: result.user.nama_lengkap,
      role: 'Owner',
      nama_usaha: result.org.nama_usaha,
      jenis_usaha: result.org.jenis_usaha as JenisUsaha,
    });

    // 7. Return response with HTTP-only cookie
    const response = NextResponse.json(
      {
        message: `Registrasi UMKM ${result.org.nama_usaha} berhasil! Dibuat ${result.coaCount} akun COA standar ${result.org.jenis_usaha}.`,
        organisasi: {
          id: result.org.id,
          nama_usaha: result.org.nama_usaha,
          jenis_usaha: result.org.jenis_usaha,
          alamat: result.org.alamat,
        },
        pengguna: {
          id: result.user.id,
          username: result.user.username,
          nama_lengkap: result.user.nama_lengkap,
          role: result.user.role,
        },
        coa_count: result.coaCount,
      },
      { status: 201 }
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
    console.error('Registration API Error:', err);
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada server saat registrasi.' },
      { status: 500 }
    );
  }
}
