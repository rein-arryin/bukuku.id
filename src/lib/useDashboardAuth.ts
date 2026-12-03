'use client';

import { useEffect, useState } from 'react';
import { UserRole, JenisUsaha } from './types';

export interface AuthUser {
  id: string;
  id_organisasi: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
}

export interface AuthOrganisasi {
  id: string;
  nama_usaha: string;
  jenis_usaha: JenisUsaha;
  alamat?: string;
}

export function useDashboardAuth(allowedRoles?: UserRole[]) {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organisasi, setOrganisasi] = useState<AuthOrganisasi | null>(null);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    async function verify() {
      try {
        const res = await fetch('/api/auth/me', {
          signal: controller.signal,
          headers: { 'Cache-Control': 'no-cache' },
        });
        clearTimeout(timeoutId);
        const data = await res.json();
        if (!isMounted) return;

        if (res.ok && data.authenticated) {
          setUser(data.user);
          setOrganisasi(data.organisasi);
          if (allowedRoles && !allowedRoles.includes(data.user.role)) {
            setAccessDenied(true);
          }
          setLoading(false);
        } else {
          setAuthError(data.error || 'Sesi login telah berakhir.');
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        const isAbort = err instanceof Error && err.name === 'AbortError';
        setAuthError(
          isAbort
            ? 'Koneksi ke server timeout. Silakan muat ulang halaman.'
            : 'Gagal memverifikasi sesi pengguna.'
        );
        setLoading(false);
      }
    }

    verify();
    return () => {
      isMounted = false;
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, []);

  return { loading, authError, accessDenied, user, organisasi };
}
