'use client';

import React from 'react';
import { Users } from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import EmployeeManagerSection from '@/components/EmployeeManagerSection';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';

export default function KaryawanPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner']);

  if (loading) return <LoadingScreen title="Memuat Data Karyawan..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Kelola Karyawan' }]}
    >
      <div className="space-y-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex items-center gap-4">
          <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
            <Users className="w-7 h-7" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Manajemen Karyawan & Pengguna
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola akun Kasir, Manajer, dan hak akses sistem untuk <strong>{organisasi.nama_usaha}</strong>
            </p>
          </div>
        </div>

        <EmployeeManagerSection currentUserId={user.id} namaUsaha={organisasi.nama_usaha} />
      </div>
    </DashboardShell>
  );
}
