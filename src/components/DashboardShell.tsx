'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { PageTransitionLink } from '@/components/PageTransitionLink';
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
  Menu,
  X,
  ChevronRight as BreadcrumbChevron,
  HelpCircle,
  Wallet,
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import { hasMenuAccess, MenuKey, getRoleDisplayLabel } from '@/lib/rbac-access';
import SupportHelpModal from '@/components/SupportHelpModal';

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    try {
      const savedScroll = sessionStorage.getItem('bukuku_sidebar_scroll_top');
      if (savedScroll && navRef.current) {
        navRef.current.scrollTop = parseInt(savedScroll, 10) || 0;
      }
    } catch {
      // ignore storage failure
    }
  }, [pathname]);

  useEffect(() => {
    document.documentElement.classList.remove('page-leaving');
    if (pathname && pathname.startsWith('/dashboard')) {
      try {
        localStorage.setItem('bukuku_last_dashboard_path', pathname);
      } catch {
        // ignore storage failure
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const visibleMainMenu = MAIN_MENU_ITEMS.filter((item) => hasMenuAccess(user.role, item.key));
  const isOwner = user.role === 'Owner';

  const roleBadgeColor = {
    Owner: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Manager: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Staff: 'bg-amber-50 text-amber-800 border-amber-200',
  }[user.role];

  const isRouteActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavContent = (isMobileDrawer = false) => {
    const navItemPadding = isMobileDrawer ? 'py-2' : 'py-2.5';
    const navItemSpacing = isMobileDrawer ? 'space-y-0.5' : 'space-y-1';

    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div
          className={`${isMobileDrawer ? 'h-14' : 'h-16'} px-4 flex items-center justify-between border-b border-slate-200/80 flex-shrink-0`}
        >
          <PageTransitionLink href="/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="relative h-9 w-9 flex-shrink-0">
              <Image
                src="/images/bukuku-logo.png"
                alt="Logo BukuKu.id"
                fill
                sizes="36px"
                className="object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-sm text-slate-900 tracking-tight truncate">
                BukuKu<span className="text-emerald-600">.id</span>
              </div>
              <div className="text-[11px] font-semibold text-slate-500 truncate">
                {organisasi.nama_usaha}
              </div>
            </div>
          </PageTransitionLink>

          {isMobileDrawer && (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          ref={isMobileDrawer ? undefined : navRef}
          onScroll={
            isMobileDrawer
              ? undefined
              : (e) => {
                  try {
                    sessionStorage.setItem('bukuku_sidebar_scroll_top', String(e.currentTarget.scrollTop));
                  } catch {
                    // ignore
                  }
                }
          }
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 ${
            isMobileDrawer ? 'py-2 space-y-0.5' : 'py-4 space-y-1'
          }`}
        >
          <div
            className={`px-3 ${isMobileDrawer ? 'pb-1' : 'pb-1.5'} text-[10px] font-bold uppercase tracking-wider text-slate-400`}
          >
            Menu Utama
          </div>

          {visibleMainMenu.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <PageTransitionLink
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3 ${navItemPadding} text-xs font-semibold transition-all duration-200 ${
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
                <span className="truncate">{item.label}</span>
              </PageTransitionLink>
            );
          })}

          {/* Secondary / Operational Links */}
          <div
            className={`${isMobileDrawer ? 'pt-2 mt-2' : 'pt-3 mt-3'} border-t border-slate-200/70 ${navItemSpacing}`}
          >
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Operasional & Pengaturan
            </div>

            <PageTransitionLink
              href="/dashboard/kasir"
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center gap-3 rounded-xl px-3 ${navItemPadding} text-xs font-semibold transition-all duration-200 ${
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
              <span className="truncate">Kasir Penjualan (POS)</span>
            </PageTransitionLink>

            {hasMenuAccess(user.role, 'beban') && (
              <PageTransitionLink
                href="/dashboard/beban"
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3 ${navItemPadding} text-xs font-semibold transition-all duration-200 ${
                  isRouteActive('/dashboard/beban')
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                }`}
              >
                <Wallet
                  className={`w-4.5 h-4.5 flex-shrink-0 ${
                    isRouteActive('/dashboard/beban')
                      ? 'text-emerald-600'
                      : 'text-slate-400 group-hover:text-slate-700'
                  }`}
                />
                <span className="truncate">Catat Beban</span>
              </PageTransitionLink>
            )}

            {isOwner && (
              <PageTransitionLink
                href="/dashboard/karyawan"
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3 ${navItemPadding} text-xs font-semibold transition-all duration-200 ${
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
                <span className="truncate">Kelola Karyawan</span>
              </PageTransitionLink>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setHelpOpen(true);
              }}
              className={`w-full group flex items-center gap-3 rounded-xl px-3 ${navItemPadding} text-xs font-semibold transition-all duration-200 text-slate-600 hover:text-emerald-800 hover:bg-emerald-50/70 border border-transparent`}
            >
              <HelpCircle className="w-4.5 h-4.5 flex-shrink-0 text-slate-400 group-hover:text-emerald-600" />
              <span className="truncate">QnA &amp; Hubungi Kami</span>
            </button>
          </div>
        </nav>

        {/* Bottom User Profile & Logout */}
        <div
          className={`${isMobileDrawer ? 'p-2' : 'p-3'} border-t border-slate-200/80 bg-slate-50/60 flex-shrink-0`}
          style={
            isMobileDrawer
              ? { paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }
              : undefined
          }
        >
          <div className={isMobileDrawer ? 'space-y-2' : 'space-y-2.5'}>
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
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col sticky top-0 h-screen w-64 bg-white border-r border-slate-200/80 z-30 flex-shrink-0 print:hidden">
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 lg:hidden flex h-[100dvh] overflow-hidden print:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl border-r border-slate-200 z-10 flex flex-col">
              {renderNavContent(true)}
            </aside>
          </div>,
          document.body
        )}

      {/* Main Content Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col transition-all duration-300">
        {/* Top Utility & Breadcrumb Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0 overflow-x-auto">
              <PageTransitionLink
                href="/dashboard"
                className="text-slate-500 hover:text-emerald-700 font-medium whitespace-nowrap"
              >
                {organisasi.nama_usaha}
              </PageTransitionLink>
              {breadcrumbs?.map((b, i) => (
                <React.Fragment key={i}>
                  <BreadcrumbChevron className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" />
                  {b.href ? (
                    <PageTransitionLink
                      href={b.href}
                      className="text-slate-500 hover:text-emerald-700 font-medium whitespace-nowrap"
                    >
                      {b.label}
                    </PageTransitionLink>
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

      <SupportHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
