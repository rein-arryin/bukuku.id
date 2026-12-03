'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FileSpreadsheet,
  ShoppingBag,
  ClipboardCheck,
  BookOpenCheck,
  FileCheck2,
  BookMarked,
  TrendingUp,
  History,
  Users,
  ShoppingCart,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ChevronRight as BreadcrumbChevron,
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import { hasMenuAccess, MenuKey, getRoleDisplayLabel } from '@/lib/rbac-access';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface DashboardShellProps {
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
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
}

interface NavItem {
  key: MenuKey;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MAIN_MENU_ITEMS: NavItem[] = [
  { key: 'ringkasan', href: '/dashboard', label: 'Ringkasan Usaha', icon: LayoutDashboard },
  { key: 'coa', href: '/dashboard/coa', label: 'Daftar Akun', icon: FileSpreadsheet },
  { key: 'transaksi', href: '/dashboard/transaksi', label: 'Transaksi', icon: ShoppingBag },
  { key: 'validasi', href: '/dashboard/validasi', label: 'Validasi Transaksi', icon: ClipboardCheck },
  {
    key: 'jurnal_pembelian',
    href: '/dashboard/jurnal-pembelian',
    label: 'Jurnal Otomatis Pembelian',
    icon: BookOpenCheck,
  },
  {
    key: 'posting_jurnal',
    href: '/dashboard/posting-jurnal',
    label: 'Posting Jurnal Pembelian',
    icon: FileCheck2,
  },
  { key: 'buku_besar', href: '/dashboard/buku-besar', label: 'Buku Besar', icon: BookMarked },
  { key: 'laporan', href: '/dashboard/laporan', label: 'Laporan Keuangan', icon: TrendingUp },
  { key: 'audit_trail', href: '/dashboard/audit-trail', label: 'Audit Trail', icon: History },
];

export default function DashboardShell({
  user,
  organisasi,
  breadcrumbs,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bukuku_sidebar_collapsed');
      if (saved === 'true') setCollapsed(true);
    } catch {
      // ignore storage failure
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('bukuku_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const visibleMainMenu = MAIN_MENU_ITEMS.filter((item) => hasMenuAccess(user.role, item.key));
  const isOwner = user.role === 'Owner';

  const roleBadgeColor = {
    Owner: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Manager: 'bg-blue-50 text-blue-800 border-blue-200',
    Staff: 'bg-amber-50 text-amber-800 border-amber-200',
  }[user.role];

  const isRouteActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavContent = (isMobileDrawer = false) => {
    const showText = isMobileDrawer || !collapsed;

    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 flex-shrink-0">
          <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-extrabold text-lg shadow-md shadow-emerald-600/20 flex-shrink-0">
              B
            </div>
            {showText && (
              <div className="min-w-0 transition-opacity duration-200">
                <div className="font-extrabold text-sm text-slate-900 tracking-tight truncate">
                  BukuKu<span className="text-emerald-600">.id</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-500 truncate">
                  {organisasi.nama_usaha}
                </div>
              </div>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              onClick={toggleCollapse}
              className="hidden lg:flex p-1.5 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition flex-shrink-0"
              title={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
              aria-label={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {showText && (
            <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Menu Utama
            </div>
          )}

          {visibleMainMenu.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={!showText ? item.label : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                  !showText ? 'justify-center' : ''
                } ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4.5 h-4.5 flex-shrink-0 transition-colors ${
                    active ? 'text-emerald-600' : 'text-slate-400 group-hover:text-slate-700'
                  }`}
                />
                {showText && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {/* Secondary / Operational Links */}
          <div className="pt-3 mt-3 border-t border-slate-200/70 space-y-1">
            {showText && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Operasional & Pengaturan
              </div>
            )}

            <Link
              href="/dashboard/kasir"
              onClick={() => setMobileOpen(false)}
              title={!showText ? 'Kasir Penjualan (POS)' : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                !showText ? 'justify-center' : ''
              } ${
                isRouteActive('/dashboard/kasir')
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
              }`}
            >
              <ShoppingCart
                className={`w-4.5 h-4.5 flex-shrink-0 ${
                  isRouteActive('/dashboard/kasir')
                    ? 'text-emerald-600'
                    : 'text-slate-400 group-hover:text-slate-700'
                }`}
              />
              {showText && <span className="truncate">Kasir Penjualan (POS)</span>}
            </Link>

            {isOwner && (
              <Link
                href="/dashboard/karyawan"
                onClick={() => setMobileOpen(false)}
                title={!showText ? 'Kelola Karyawan' : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                  !showText ? 'justify-center' : ''
                } ${
                  isRouteActive('/dashboard/karyawan')
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                }`}
              >
                <Users
                  className={`w-4.5 h-4.5 flex-shrink-0 ${
                    isRouteActive('/dashboard/karyawan')
                      ? 'text-emerald-600'
                      : 'text-slate-400 group-hover:text-slate-700'
                  }`}
                />
                {showText && <span className="truncate">Kelola Karyawan</span>}
              </Link>
            )}
          </div>
        </nav>

        {/* Bottom User Profile & Logout */}
        <div className="p-3 border-t border-slate-200/80 bg-slate-50/60 flex-shrink-0">
          {showText ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{user.nama_lengkap}</p>
                  <p className="text-[11px] text-slate-500 truncate">@{user.username}</p>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border flex-shrink-0 ${roleBadgeColor}`}>
                  {getRoleDisplayLabel(user.role)}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold text-slate-700 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar Sistem</span>
              </button>
            </div>
          ) : (
            <button
              onClick={handleLogout}
              title="Keluar Sistem"
              className="w-full flex items-center justify-center p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-screen bg-white border-r border-slate-200/80 z-30 transition-all duration-300 ease-in-out flex-shrink-0 print:hidden ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl border-r border-slate-200 z-10 flex flex-col">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col transition-all duration-300">
        {/* Top Utility & Breadcrumb Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              onClick={toggleCollapse}
              className="hidden lg:inline-flex items-center justify-center p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0 overflow-x-auto">
              <Link
                href="/dashboard"
                className="text-slate-500 hover:text-emerald-700 font-medium whitespace-nowrap"
              >
                {organisasi.nama_usaha}
              </Link>
              {breadcrumbs?.map((b, i) => (
                <React.Fragment key={i}>
                  <BreadcrumbChevron className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" />
                  {b.href ? (
                    <Link
                      href={b.href}
                      className="text-slate-500 hover:text-emerald-700 font-medium whitespace-nowrap"
                    >
                      {b.label}
                    </Link>
                  ) : (
                    <span className="font-bold text-slate-900 truncate">{b.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              Usaha {organisasi.jenis_usaha}
            </span>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${roleBadgeColor}`}>
              {getRoleDisplayLabel(user.role)}
            </span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20">
          {children}
        </main>
      </div>
    </div>
  );
}
