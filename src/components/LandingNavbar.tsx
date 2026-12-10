'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Menu, X } from 'lucide-react';
import { PageTransitionLink } from '@/components/PageTransitionLink';

export default function LandingNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const getScrollBehavior = (): ScrollBehavior => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return prefersReduced ? 'auto' : 'smooth';
  };

  const handleScrollToTop = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMenuOpen(false);
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    });
  };

  const handleScrollToSection = (sectionId: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMenuOpen(false);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
      }
    });
  };

  const handleScrollToQnaBottom = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMenuOpen(false);
    window.requestAnimationFrame(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: getScrollBehavior(),
      });
    });
  };

  return (
    <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <PageTransitionLink href="/" className="flex items-center gap-2.5 group">
          <div className="relative h-9 w-9 shrink-0 group-hover:scale-105 transition-transform">
            <Image
              src="/images/bukuku-logo.png"
              alt="Logo BukuKu.id"
              fill
              sizes="36px"
              className="object-contain"
              priority
            />
          </div>
          <div className="flex items-center">
            <span className="font-extrabold text-xl text-slate-900 tracking-tight">
              BukuKu<span className="text-emerald-600">.id</span>
            </span>
            <span className="text-xs ml-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 hidden sm:inline">
              Aplikasi UMKM
            </span>
          </div>
        </PageTransitionLink>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-2 lg:gap-3" aria-label="Navigasi utama">
          <a
            href="#top"
            onClick={handleScrollToTop}
            className="px-3 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            Home
          </a>
          <a
            href="#usaha-peran"
            onClick={handleScrollToSection('usaha-peran')}
            className="px-3 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            Usaha &amp; Peran
          </a>
          <a
            href="#qna"
            onClick={handleScrollToQnaBottom}
            className="px-3 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            QnA
          </a>
          <a
            href="#hubungi-kami"
            onClick={handleScrollToQnaBottom}
            className="px-3 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            Hubungi Kami
          </a>
          <PageTransitionLink
            href="/login"
            className="px-4 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-slate-700 hover:text-emerald-700 transition"
          >
            Masuk
          </PageTransitionLink>
          <PageTransitionLink
            href="/register"
            className="px-4 py-2 min-h-[44px] inline-flex items-center text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition"
          >
            Daftar Gratis
          </PageTransitionLink>
        </nav>

        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
          className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Dropdown Menu */}
      {menuOpen && (
        <nav
          aria-label="Menu mobile"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg"
        >
          <a
            href="#top"
            onClick={handleScrollToTop}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition"
          >
            Home
          </a>
          <a
            href="#usaha-peran"
            onClick={handleScrollToSection('usaha-peran')}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition"
          >
            Usaha &amp; Peran
          </a>
          <a
            href="#qna"
            onClick={handleScrollToQnaBottom}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition"
          >
            QnA
          </a>
          <a
            href="#hubungi-kami"
            onClick={handleScrollToQnaBottom}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition"
          >
            Hubungi Kami
          </a>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            <PageTransitionLink
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              Masuk
            </PageTransitionLink>
            <PageTransitionLink
              href="/register"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-sm font-semibold text-white shadow-sm transition"
            >
              Daftar Gratis
            </PageTransitionLink>
          </div>
        </nav>
      )}
    </header>
  );
}
