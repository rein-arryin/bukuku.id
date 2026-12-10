import { Briefcase, Store, Factory, ArrowRight, ShoppingCart, BarChart3, Users } from 'lucide-react';
import FaqContactSection from '@/components/FaqContactSection';
import LandingNavbar from '@/components/LandingNavbar';
import { PageTransitionLink, PageTransitionShell } from '@/components/PageTransitionLink';

export default function HomePage() {
  return (
    <PageTransitionShell className="min-h-screen flex flex-col justify-between bg-gradient-to-b from-slate-50 via-white to-emerald-50/20">
      {/* Top Navbar */}
      <LandingNavbar />

      {/* Main Content */}
      <main className="flex-1 w-full">
        {/* Hero Section: Full Viewport Height & Exact Center */}
        <section className="w-full min-h-[calc(100svh-4rem)] sm:min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 sm:px-10 lg:px-12 py-12 sm:py-16">
          <div className="text-center max-w-4xl mx-auto w-full flex flex-col items-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold mb-6">
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              Pembukuan Rapi &amp; Kasir Praktis untuk Usaha Anda
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight space-y-1">
              <span className="block overflow-hidden pb-1">
                <span className="hero-reveal-line-1">
                  Kelola Penjualan dan Keuangan Usaha Bersama
                </span>
              </span>
              <span className="block overflow-hidden pb-1">
                <span className="hero-reveal-line-2 text-emerald-600">
                  BukuKu.id
                </span>
              </span>
            </h1>

            <p className="mt-6 text-sm sm:text-lg text-slate-600 leading-relaxed space-y-1">
              <span className="hero-sentence-1">
                Aplikasi pembukuan digital yang dirancang khusus untuk kemudahan pemilik usaha, manajer, dan kasir UMKM di Indonesia.
              </span>{' '}
              <span className="hero-sentence-2">
                Catat transaksi harian secara instan dan pantau laporan keuangan tanpa ribet.
              </span>
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center items-stretch sm:items-center">
              <PageTransitionLink
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[44px] text-sm sm:text-base font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-lg shadow-emerald-600/25 hover:-translate-y-1 hover:shadow-xl hover:shadow-emerald-600/30 transition-all duration-200 group"
              >
                Mulai Daftar Sekarang
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </PageTransitionLink>
              <PageTransitionLink
                href="/login"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[44px] text-sm sm:text-base font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all duration-200"
              >
                Masuk Akun
              </PageTransitionLink>
            </div>
          </div>
        </section>

        {/* Sections Container */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div id="usaha-peran" className="pt-2 scroll-mt-20 space-y-5">
            {/* 3 Supported Business Types */}
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
              <div className="max-w-2xl">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
                  Kategori Usaha yang Didukung
                </h2>
                <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
                  Daftar akun otomatis menyesuaikan sektor bisnis Anda
                </p>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Jasa */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#2563EB] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <Briefcase className="w-3.5 h-3.5 shrink-0" />
                      Usaha Jasa
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-slate-700 font-semibold border border-slate-200">
                      Konsultan &amp; Service
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Pencatatan pendapatan jasa dan biaya operasional langsung seperti bengkel, salon, konsultan, desain, dan agensi.
                  </p>
                </div>

                {/* Dagang */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#16A34A] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      Usaha Dagang
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-slate-700 font-semibold border border-slate-200">
                      Retail &amp; Grosir
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Pencatatan kasir cepat, penjualan barang, persediaan barang dagangan, dan perhitungan harga pokok penjualan (HPP).
                  </p>
                </div>

                {/* Manufaktur */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EA580C] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <Factory className="w-3.5 h-3.5 shrink-0" />
                      Usaha Manufaktur
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white text-slate-700 font-semibold border border-slate-200">
                      Pabrik &amp; Olahan
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Mencatat pengolahan bahan baku, biaya tenaga kerja langsung, hingga menjadi barang jadi siap jual.
                  </p>
                </div>
              </div>
            </section>

            {/* User Roles Clarity */}
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
              <div className="max-w-2xl">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
                  Peran Pengguna yang Jelas dan Efisien
                </h2>
                <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
                  Setiap karyawan punya tugas masing-masing
                </p>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Owner */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EA580C] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      Owner
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                      Pemilik Usaha
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Akses penuh mengelola akun karyawan, memantau ringkasan omzet, serta <strong>mengunduh dan mencetak laporan keuangan</strong>.
                  </p>
                </div>

                {/* Manager */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#2563EB] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                      Manager
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                      Manajer
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Akses pantau performa usaha, validasi transaksi, kelola jurnal, serta analisis laporan keuangan perusahaan.
                  </p>
                </div>

                {/* Kasir */}
                <div className="bg-slate-50/70 border border-slate-200/80 text-slate-900 rounded-2xl p-4 shadow-xs hover:-translate-y-1 hover:shadow-md transition-all duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#16A34A] text-white font-bold text-xs sm:text-sm shadow-xs">
                      <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                      Kasir
                    </h3>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                      Kasir &amp; Staf
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Fokus operasional: <strong>catat transaksi dan pesanan pelanggan secara langsung (real-time)</strong> saat pesanan masuk.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* QnA & Hubungi Kami */}
          <FaqContactSection />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} BukuKu.id &bull; Solusi Pembukuan &amp; Kasir UMKM Praktis
        </div>
      </footer>
    </PageTransitionShell>
  );
}
