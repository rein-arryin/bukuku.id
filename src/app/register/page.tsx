'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Building2, UserCheck, Briefcase, Store, Factory, ArrowRight, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { JenisUsaha } from '@/lib/types';
import { PageTransitionLink, PageTransitionShell } from '@/components/PageTransitionLink';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    nama_usaha: '',
    jenis_usaha: 'Jasa' as JenisUsaha,
    alamat: '',
    nama_lengkap: '',
    username: '',
    password: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Terjadi kesalahan saat pendaftaran.');
      }

      // Success: full navigation to dashboard with fresh cookie
      window.location.href = '/dashboard';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal melakukan pendaftaran akun.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageTransitionShell className="min-h-screen bg-slate-50 py-8 sm:py-12 px-4 sm:px-6 lg:px-8 flex flex-col">
      {/* Top-Left Back Button */}
      <div className="max-w-7xl w-full mx-auto mb-6">
        <PageTransitionLink
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-emerald-700 hover:border-emerald-300 text-sm font-semibold shadow-xs transition"
        >
          &larr; Kembali
        </PageTransitionLink>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="max-w-xl w-full">
          {/* Header */}
          <div className="text-center mb-8">
            <PageTransitionLink href="/" className="inline-flex items-center gap-2.5 mb-4 group">
              <div className="relative h-10 w-10 shrink-0 group-hover:scale-105 transition-transform">
                <Image
                  src="/images/bukuku-logo.png"
                  alt="Logo BukuKu.id"
                  fill
                  sizes="40px"
                  className="object-contain"
                  priority
                />
              </div>
              <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
                BukuKu<span className="text-emerald-600">.id</span>
              </span>
            </PageTransitionLink>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Daftarkan Usaha Anda
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
            Mulai kelola pembukuan usaha Anda secara rapi dan praktis.
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xl shadow-slate-200/40">
          {errorMessage && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-rose-800 text-xs sm:text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-600" />
              <div>
                <span className="font-semibold">Pendaftaran Gagal: </span>
                {errorMessage}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Profil Usaha */}
            <div>
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wider mb-3">
                <Building2 className="w-4 h-4 text-emerald-600" />
                Informasi Usaha
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                    Nama Usaha / Toko <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="nama_usaha"
                    required
                    value={formData.nama_usaha}
                    onChange={handleChange}
                    placeholder="Contoh: Kopi Kenangan, Toko Berkah Mandiri"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                    Jenis Karakteristik Usaha <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(['Jasa', 'Dagang', 'Manufaktur'] as JenisUsaha[]).map((type) => {
                      const isSelected = formData.jenis_usaha === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setFormData({ ...formData, jenis_usaha: type })}
                          className={`py-3 px-3 rounded-xl border text-center transition flex flex-col items-center gap-1.5 ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 font-bold shadow-xs'
                              : 'border-slate-200 hover:border-slate-300 text-slate-700'
                          }`}
                        >
                          {type === 'Jasa' && <Briefcase className={`w-5 h-5 ${isSelected ? 'text-emerald-700' : 'text-slate-400'}`} />}
                          {type === 'Dagang' && <Store className={`w-5 h-5 ${isSelected ? 'text-emerald-700' : 'text-slate-400'}`} />}
                          {type === 'Manufaktur' && <Factory className={`w-5 h-5 ${isSelected ? 'text-emerald-700' : 'text-slate-400'}`} />}
                          <span className="text-xs">{type}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                    Alamat Operasional (Opsional)
                  </label>
                  <textarea
                    name="alamat"
                    rows={2}
                    value={formData.alamat}
                    onChange={handleChange}
                    placeholder="Jl. Merdeka No. 10..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Separator */}
            <div className="border-t border-slate-100 my-4" />

            {/* Section 2: Akun Pemilik */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wider">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  Akun Pemilik (Owner)
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Pemilik Usaha
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                    Nama Lengkap Pemilik <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="nama_lengkap"
                    required
                    value={formData.nama_lengkap}
                    onChange={handleChange}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm placeholder:text-slate-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                      Username <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="username"
                      required
                      minLength={3}
                      value={formData.username}
                      onChange={handleChange}
                      placeholder="budi_owner"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        required
                        minLength={6}
                        value={formData.password}
                        onChange={handleChange}
                        placeholder="Min. 6 karakter"
                        className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-xs sm:text-sm placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Mendaftarkan Usaha...
                </>
              ) : (
                <>
                  Daftarkan Usaha & Masuk
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <div className="mt-6 text-center text-xs sm:text-sm text-slate-600">
            Sudah memiliki akun usaha?{' '}
            <PageTransitionLink href="/login" className="text-emerald-600 font-bold hover:underline">
              Masuk di sini
            </PageTransitionLink>
          </div>
        </div>
        </div>
      </div>
    </PageTransitionShell>
  );
}
