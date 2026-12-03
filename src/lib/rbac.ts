import { NextRequest, NextResponse } from 'next/server';
import { prisma } from './prisma';
import { getCurrentSession } from './auth';
import { TenantSessionPayload, UserRole } from './types';
import { getRoleDisplayLabel } from './rbac-access';

export type { MenuKey } from './rbac-access';
export { hasMenuAccess, getRoleDisplayLabel } from './rbac-access';

export interface ActiveSessionResult {
  session?: TenantSessionPayload;
  errorResponse?: NextResponse;
}

/**
 * Verifies JWT session AND live database user state (is_active, deleted_at, live role)
 * and enforces optional allowedRoles RBAC at the backend API boundary.
 */
export async function requireActiveSession(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<ActiveSessionResult> {
  const jwtSession = await getCurrentSession(req);
  if (!jwtSession || !jwtSession.userId || !jwtSession.id_organisasi) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Unauthorized: Sesi tidak ditemukan atau sudah berakhir.' },
        { status: 401 }
      ),
    };
  }

  const dbUser = await prisma.pengguna.findUnique({
    where: { id: jwtSession.userId },
    include: { organisasi: true },
  });

  if (!dbUser || !dbUser.organisasi || !dbUser.is_active || dbUser.deleted_at) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Akun Anda tidak aktif atau akses telah dicabut.' },
        { status: 401 }
      ),
    };
  }

  const liveRole = dbUser.role as UserRole;
  if (allowedRoles && !allowedRoles.includes(liveRole)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Akses ditolak: Role ${getRoleDisplayLabel(liveRole)} tidak memiliki izin untuk fitur ini.`,
        },
        { status: 403 }
      ),
    };
  }

  return {
    session: {
      userId: dbUser.id,
      id_organisasi: dbUser.id_organisasi,
      username: dbUser.username,
      nama_lengkap: dbUser.nama_lengkap,
      role: liveRole,
      nama_usaha: dbUser.organisasi.nama_usaha,
      jenis_usaha: dbUser.organisasi.jenis_usaha as TenantSessionPayload['jenis_usaha'],
    },
  };
}
