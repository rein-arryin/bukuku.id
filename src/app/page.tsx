import Link from 'next/link';
import { Briefcase, Store, Factory, ArrowRight, ShoppingCart, BarChart3, Users } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-b from-slate-50 via-white to-emerald-50/20">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/20 font-extrabold text-xl">
              B
            </div>
            <div>
              <span className="font-extrabold text-xl text-slate-900 tracking-tight">BukuKu<span className="text-emerald-600">.id</span></span>
              <span className="text-xs ml-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 hidden sm:inline">
                Aplikasi UMKM
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-emerald-700 transition"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition"
            >
              Daftar Gratis
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex-1 flex flex-col justify-center">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold mb-6">
            <ShoppingCart className="w-3.5 h-3.5" />
            Pembukuan Rapi & Kasir Praktis untuk Usaha Anda
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Kelola Penjualan & Keuangan Usaha Bersama <span className="text-emerald-600">BukuKu.id</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-slate-600 leading-relaxed">
            Aplikasi pembukuan digital yang dirancang khusus untuk kemudahan pemilik usaha, manajer, dan kasir UMKM di Indonesia. Catat transaksi harian secara instan dan pantau laporan keuangan tanpa ribet.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-lg shadow-emerald-600/25 transition group"
            >
              Mulai Daftar Sekarang
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl shadow-sm transition"
            >
              Masuk ke Akun
            </Link>
          </div>
        </div>

        {/* 3 Supported Business Types */}
        <div className="mt-20">
          <h2 className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 mb-8">
            Siap Digunakan untuk Semua Karakter Usaha
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Jasa */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                <Briefcase className="w-6 h-6" />
              </div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-slate-900">Usaha Jasa</h3>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                  Konsultan & Service
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Pencatatan pendapatan jasa dan biaya operasional langsung seperti bengkel, salon, konsultan, desain, dan agensi.
              </p>
            </div>

            {/* Dagang */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <Store className="w-6 h-6" />
              </div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-slate-900">Usaha Dagang</h3>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                  Retail & Grosir
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Pencatatan kasir cepat, penjualan barang, persediaan barang dagangan, dan perhitungan harga pokok penjualan (HPP).
              </p>
            </div>

            {/* Manufaktur */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <Factory className="w-6 h-6" />
              </div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-slate-900">Usaha Manufaktur</h3>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold border border-amber-200">
                  Pabrik & Olahan
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Mencatat pengolahan bahan baku, biaya tenaga kerja langsung, hingga menjadi barang jadi siap jual.
              </p>
            </div>
          </div>
        </div>

        {/* User Roles Clarity */}
        <div className="mt-16 bg-white rounded-3xl p-8 border border-slate-200/80 shadow-sm">
          <div className="max-w-2xl">
            <span className="text-emerald-600 text-xs font-bold uppercase tracking-wider">
              Peran Pengguna yang Jelas & Efisien
            </span>
            <h2 className="text-2xl font-extrabold mt-1 tracking-tight text-slate-900">
              Setiap Karyawan Punya Tugas Masing-Masing
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-2 font-bold text-emerald-900 text-base">
                <Users className="w-5 h-5 text-emerald-600" />
                Pemilik Usaha (Owner)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Akses penuh mengelola akun karyawan, memantau ringkasan omzet, serta <strong>mengunduh dan mencetak laporan keuangan</strong>.
              </p>
            </div>

            <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-2 font-bold text-blue-900 text-base">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                Manajer (Manager)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Akses pantau performa usaha, melihat rekap transaksi dan analisis keuangan tanpa mengubah pengaturan bisnis.
              </p>
            </div>

            <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-2 font-bold text-amber-900 text-base">
                <ShoppingCart className="w-5 h-5 text-amber-600" />
                Kasir & Staf (Staff)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Fokus operasional: <strong>catat transaksi dan pesanan pelanggan secara langsung (real-time)</strong> saat pesanan masuk.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 mt-16">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} BukuKu.id &bull; Solusi Pembukuan & Kasir UMKM Praktis
        </div>
      </footer>
    </div>
  );
}
