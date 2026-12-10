'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, LayoutDashboard, FileSpreadsheet, ShoppingCart, TrendingUp } from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';

interface NavbarProps {
  user: {
    nama_lengkap: string;
    username: string;
    role: UserRole;
  };
  organisasi: {
    id: string;
    nama_usaha: string;
    jenis_usaha: JenisUsaha;
  };
}

export default function DashboardNavbar({ user, organisasi }: NavbarProps) {
  const pathname = usePathname();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const roleLabel = {
    Owner: 'Pemilik (Owner)',
    Manager: 'Manajer',
    Staff: 'Kasir / Staf',
  }[user.role];

  const roleBadgeColor = {
    Owner: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Manager: 'bg-blue-50 text-blue-800 border-blue-200',
    Staff: 'bg-amber-50 text-amber-800 border-amber-200',
  }[user.role];

  // Role permissions
  const isStaff = user.role === 'Staff';
  const canViewReports = user.role === 'Owner' || user.role === 'Manager';

  // Kasir & Input Transaksi is exclusively for Staff role
  const navLinks = [
    { href: '/dashboard', label: 'Ringkasan Usaha', icon: LayoutDashboard },
    ...(isStaff ? [{ href: '/dashboard/kasir', label: 'Kasir & Transaksi', icon: ShoppingCart }] : []),
    ...(!isStaff ? [{ href: '/dashboard/coa', label: 'Daftar Akun', icon: FileSpreadsheet }] : []),
    ...(canViewReports ? [{ href: '/dashboard/laporan', label: 'Laporan Keuangan', icon: TrendingUp }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between">
          {/* Brand & Tenant Identity */}
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-extrabold text-xl shadow-md shadow-emerald-600/20">
                B
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-base text-slate-900 tracking-tight">
                    BukuKu<span className="text-emerald-600">.id</span>
                  </span>
                  <span className="text-slate-300 font-light">|</span>
                  <span className="font-bold text-sm text-slate-800">{organisasi.nama_usaha}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    {organisasi.jenis_usaha}
                  </span>
                </div>
              </div>
            </Link>

            {/* Navigation Tabs (Daftar Akun hidden for Staff) */}
            <nav className="hidden md:flex items-center gap-1.5 ml-6 pl-6 border-l border-slate-200">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* User profile & Logout */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2.5 text-right">
              <div>
                <div className="text-xs font-bold text-slate-900">{user.nama_lengkap}</div>
                <div className="text-[11px] text-slate-500">@{user.username}</div>
              </div>
              <span className={`text-[11px] px-2.5 py-1 rounded-full font-bold border ${roleBadgeColor}`}>
                {roleLabel}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
              title="Keluar dari sistem"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              Keluar
            </button>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="md:hidden flex items-center gap-2 py-2 border-t border-slate-100 overflow-x-auto">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </header>
  );
}
