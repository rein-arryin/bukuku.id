'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { escapeCsvCell } from '@/lib/csv';
import {
  ShoppingCart,
  PlusCircle,
  TrendingUp,
  Receipt,
  Download,
  Printer,
  Users,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  FileSpreadsheet,
  ArrowRight,
  Filter,
  Trash2,
  ClipboardCheck,
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import DashboardShell from '@/components/DashboardShell';
import ProfitLossChart from '@/components/ProfitLossChart';

interface OrgData {
  id: string;
  nama_usaha: string;
  jenis_usaha: JenisUsaha;
  alamat?: string;
}

interface UserData {
  id: string;
  id_organisasi: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
}

interface TransactionItem {
  id: string;
  nomor_transaksi: string;
  tipe: string;
  deskripsi: string;
  pelanggan?: string;
  metode_bayar: string;
  total: number;
  created_at: string;
  pengguna?: {
    nama_lengkap: string;
    username: string;
    role: string;
  };
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [organisasi, setOrganisasi] = useState<OrgData | null>(null);

  // Stats & Data
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [coaCount, setCoaCount] = useState<number>(0);

  // Month & Year Filter State
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());

  // Real-time Cashier / Sales Modal
  const [showSalesModal, setShowSalesModal] = useState(false);
  const [salesSubmitting, setSalesSubmitting] = useState(false);
  const [salesForm, setSalesForm] = useState({
    deskripsi: '',
    pelanggan: '',
    metode_bayar: 'Tunai',
    rawTotal: '', // Raw numeric string for robust parsing
  });
  const [salesSuccess, setSalesSuccess] = useState('');
  const [salesError, setSalesError] = useState('');

  // Delete Transaction Modal
  const [deleteTrxTarget, setDeleteTrxTarget] = useState<TransactionItem | null>(null);
  const [deleteTrxSubmitting, setDeleteTrxSubmitting] = useState(false);
  const [deleteTrxMessage, setDeleteTrxMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 1. Fetch current session & organization data with safe timeout
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    async function checkAuth() {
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

          loadTransactions();

          // Fetch COA count only if allowed (Manager/Owner)
          if (data.user.role !== 'Staff') {
            fetch('/api/coa')
              .then((r) => r.json())
              .then((coaRes) => {
                if (coaRes.accounts) setCoaCount(coaRes.accounts.length);
              })
              .catch(() => {});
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
            ? 'Koneksi ke server timeout (melebihi 6 detik). Silakan muat ulang halaman.'
            : 'Gagal memverifikasi sesi usaha.'
        );
        setLoading(false);
      }
    }

    checkAuth();

    return () => {
      isMounted = false;
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, []);

  const loadTransactions = async () => {
    try {
      const res = await fetch('/api/transaksi');
      const data = await res.json();
      if (res.ok && data.transactions) {
        setTransactions(data.transactions);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Robust Nominal Input Formatter (Fixes bug where numbers could not be entered)
  const handleNominalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Strip non-digit characters to ensure 100% clean parsing without NaN
    const rawVal = e.target.value.replace(/[^0-9]/g, '');
    setSalesForm({
      ...salesForm,
      rawTotal: rawVal,
    });
  };

  // Staff / Kasir & Owner Real-time Sales Submit
  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalesError('');
    setSalesSuccess('');

    const numericValue = parseInt(salesForm.rawTotal, 10);
    if (!salesForm.deskripsi.trim()) {
      setSalesError('Keterangan penjualan wajib diisi.');
      return;
    }
    if (isNaN(numericValue) || numericValue <= 0) {
      setSalesError('Nominal transaksi harus lebih besar dari Rp 0.');
      return;
    }

    setSalesSubmitting(true);

    try {
      const res = await fetch('/api/transaksi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deskripsi: salesForm.deskripsi,
          pelanggan: salesForm.pelanggan,
          metode_bayar: salesForm.metode_bayar,
          total: numericValue,
          tipe: 'Penjualan',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan transaksi.');
      }

      setSalesSuccess('Transaksi penjualan berhasil dicatat!');
      setSalesForm({
        deskripsi: '',
        pelanggan: '',
        metode_bayar: 'Tunai',
        rawTotal: '',
      });
      loadTransactions();
      setTimeout(() => {
        setSalesSuccess('');
        setShowSalesModal(false);
      }, 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem.';
      setSalesError(msg);
    } finally {
      setSalesSubmitting(false);
    }
  };

  // Delete Transaction Handler
  const handleConfirmDeleteTransaction = async () => {
    if (!deleteTrxTarget) return;
    setDeleteTrxSubmitting(true);

    try {
      const res = await fetch(`/api/transaksi?id=${deleteTrxTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghapus transaksi.');
      }

      setDeleteTrxTarget(null);
      setDeleteTrxMessage({ type: 'success', text: data.message });
      loadTransactions();
      setTimeout(() => setDeleteTrxMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus transaksi.';
      setDeleteTrxMessage({ type: 'error', text: msg });
      setDeleteTrxTarget(null);
    } finally {
      setDeleteTrxSubmitting(false);
    }
  };

  // Filtered Transactions by Month & Year
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const d = new Date(t.created_at);
      const matchYear = selectedYear === 'all' || d.getFullYear().toString() === selectedYear;
      const matchMonth = selectedMonth === 'all' || (d.getMonth() + 1).toString() === selectedMonth;
      return matchYear && matchMonth;
    });
  }, [transactions, selectedMonth, selectedYear]);

  // Total Accumulation of Currently Filtered Transactions
  const filteredTotalSum = useMemo(() => {
    return filteredTransactions.reduce((sum, item) => sum + item.total, 0);
  }, [filteredTransactions]);

  // Download / Export Recap to CSV / Excel (For Manager & Owner)
  const handleExportCSV = () => {
    if (filteredTransactions.length === 0) {
      alert('Belum ada transaksi pada periode yang dipilih untuk diunduh.');
      return;
    }

    const headers = ['Nomor Transaksi', 'Tanggal', 'Tipe', 'Pelanggan', 'Keterangan', 'Metode Bayar', 'Total (Rp)', 'Kasir/Operator'];
    const rows = filteredTransactions.map((t) => [
      escapeCsvCell(t.nomor_transaksi),
      escapeCsvCell(new Date(t.created_at).toLocaleString('id-ID')),
      escapeCsvCell(t.tipe),
      escapeCsvCell(t.pelanggan || '-'),
      escapeCsvCell(t.deskripsi),
      escapeCsvCell(t.metode_bayar),
      escapeCsvCell(t.total),
      escapeCsvCell(t.pengguna?.nama_lengkap || '-'),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Rekap_Transaksi_${organisasi?.nama_usaha.replace(/\s+/g, '_')}_${selectedYear}_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  if (authError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Sesi Telah Berakhir</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{authError}</p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button
              onClick={async () => {
                await fetch('/api/auth/logout', { method: 'POST' });
                window.location.href = '/login';
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition"
            >
              Masuk Kembali
            </button>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
            >
              Coba Muat Ulang
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !user || !organisasi) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm max-w-sm w-full mx-4">
          <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-800">Menyiapkan BukuKu.id...</p>
          <p className="text-xs text-slate-500 mt-1">Memuat data pembukuan usaha Anda</p>
        </div>
      </div>
    );
  }

  const isOwner = user.role === 'Owner';
  const isManager = user.role === 'Manager';
  const isStaff = user.role === 'Staff';
  const canDownloadRecap = isOwner || isManager;

  const monthOptions = [
    { value: 'all', label: 'Semua Bulan' },
    { value: '1', label: 'Januari' },
    { value: '2', label: 'Februari' },
    { value: '3', label: 'Maret' },
    { value: '4', label: 'April' },
    { value: '5', label: 'Mei' },
    { value: '6', label: 'Juni' },
    { value: '7', label: 'Juli' },
    { value: '8', label: 'Agustus' },
    { value: '9', label: 'September' },
    { value: '10', label: 'Oktober' },
    { value: '11', label: 'November' },
    { value: '12', label: 'Desember' },
  ];

  const yearOptions = ['all', '2024', '2025', '2026', '2027'];

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Ringkasan Usaha' }]}
    >
      <div className="space-y-6">
        {/* Top Action & Welcome Banner */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-900 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
          <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur border border-white/20 text-xs font-medium text-emerald-200 mb-2">
                <span>{organisasi.nama_usaha}</span> &bull; <span>Usaha {organisasi.jenis_usaha}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Halo, {user.nama_lengkap}!
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-emerald-100 max-w-xl">
                {isStaff && 'Selamat bertugas! Silakan gunakan tombol di bawah untuk mencatat transaksi dan pesanan pelanggan secara langsung.'}
                {isManager && 'Akses manajerial aktif: Pantau transaksi harian dan unduh rekapan laporan keuangan usaha.'}
                {isOwner && 'Kelola seluruh aktivitas operasional, pantau omzet penjualan, dan unduh laporan keuangan usaha Anda.'}
              </p>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Staff exclusively can open real-time cashier */}
              {isStaff && (
                <>
                  <Link
                    href="/dashboard/transaksi"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-emerald-900 hover:bg-emerald-50 font-bold text-xs sm:text-sm shadow-md transition group"
                  >
                    <PlusCircle className="w-5 h-5 text-emerald-600 group-hover:scale-110 transition-transform" />
                    Input Transaksi Pembelian
                  </Link>
                  <Link
                    href="/dashboard/kasir"
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/50 shadow-sm transition"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Kasir Penjualan
                  </Link>
                </>
              )}

              {/* Owner: Simplified executive actions */}
              {isOwner && (
                <>
                  <Link
                    href="/dashboard/laporan"
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white text-emerald-900 hover:bg-emerald-50 font-bold text-xs shadow-md transition"
                  >
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    Laporan Keuangan
                  </Link>
                  <Link
                    href="/dashboard/karyawan"
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/50 shadow-sm transition"
                  >
                    <Users className="w-4 h-4" />
                    Kelola Karyawan
                  </Link>
                </>
              )}

              {/* Manager can view financial reports & download recap */}
              {isManager && (
                <>
                  <a
                    href="/dashboard/laporan"
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/50 shadow-sm transition"
                  >
                    <TrendingUp className="w-4 h-4" />
                    Laporan Keuangan SAK EMKM
                  </a>
                  <button
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-700/60 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/30 shadow-sm transition"
                    title="Unduh rekapan transaksi ke format Excel / CSV"
                  >
                    <Download className="w-4 h-4" />
                    Unduh Rekapan
                  </button>
                  <button
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-700/60 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/30 shadow-sm transition"
                    title="Cetak Ringkasan"
                  >
                    <Printer className="w-4 h-4" />
                    Cetak
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* OWNER SIMPLIFIED EXECUTIVE DASHBOARD */}
        {isOwner ? (
          <>
            {/* 3 Clean Executive Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Total Penjualan Keseluruhan</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Rp {transactions.reduce((acc, t) => acc + t.total, 0).toLocaleString('id-ID')}
                </div>
                <div className="text-[11px] text-emerald-600 font-medium mt-1">
                  Dari {transactions.length} total transaksi
                </div>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Daftar Akun</span>
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {coaCount} Akun
                </div>
                <div className="text-[11px] text-purple-700 font-medium mt-1">
                  <Link href="/dashboard/coa" className="hover:underline flex items-center gap-1">
                    Buka Daftar Akun <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Peran Akun</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900">
                  Pemilik (Owner)
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Akses Penuh &amp; Laporan
                </div>
              </div>
            </div>

            {/* Grafik Laba Rugi Periodik (Harian / Mingguan / Bulanan) */}
            <ProfitLossChart />

            {/* Compact Recent Transactions Preview */}
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Transaksi Terbaru</h3>
                  <p className="text-[11px] text-slate-500">
                    5 aktivitas transaksi terakhir pada usaha Anda
                  </p>
                </div>
                <Link
                  href="/dashboard/transaksi"
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
                >
                  Lihat Semua <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {transactions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Belum ada transaksi tercatat.
                  </div>
                ) : (
                  transactions.slice(0, 5).map((t) => (
                    <div
                      key={t.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {t.nomor_transaksi}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            {t.metode_bayar}
                          </span>
                        </div>
                        <p className="text-slate-600 truncate mt-0.5">{t.deskripsi}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="font-mono font-bold text-emerald-700">
                          Rp {t.total.toLocaleString('id-ID')}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(t.created_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Compact Owner Shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link
                href="/dashboard/karyawan"
                className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm hover:border-emerald-300 hover:shadow-md transition flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Kelola Karyawan</div>
                    <div className="text-[11px] text-slate-500">Atur akun Manajer &amp; Kasir</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
              </Link>

              <Link
                href="/dashboard/validasi"
                className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm hover:border-emerald-300 hover:shadow-md transition flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Validasi Transaksi</div>
                    <div className="text-[11px] text-slate-500">Tinjau pengajuan pembelian</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
              </Link>

              <Link
                href="/dashboard/laporan"
                className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm hover:border-emerald-300 hover:shadow-md transition flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Laporan SAK EMKM</div>
                    <div className="text-[11px] text-slate-500">Laba Rugi, Neraca &amp; CALK</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
              </Link>
            </div>
          </>
        ) : (
          <>
            {/* Financial & Operational Summary Cards (Manager & Staff) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Omzet Keseluruhan */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Total Penjualan Keseluruhan</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Rp {transactions.reduce((acc, t) => acc + t.total, 0).toLocaleString('id-ID')}
                </div>
                <div className="text-[11px] text-emerald-600 font-medium mt-1">
                  Dari {transactions.length} total transaksi
                </div>
              </div>

              {/* Card 2: Jumlah Transaksi Terfilter */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Transaksi (Sesuai Filter)</span>
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Receipt className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {filteredTransactions.length}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Transaksi pada periode aktif
                </div>
              </div>

              {/* Card 3: Daftar Akun (Hidden for Staff) */}
              {!isStaff ? (
                <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                    <span>Daftar Akun</span>
                    <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {coaCount} Akun
                  </div>
                  <div className="text-[11px] text-purple-700 font-medium mt-1">
                    <Link href="/dashboard/coa" className="hover:underline flex items-center gap-1">
                      Buka Daftar Akun <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                    <span>Status Kasir</span>
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-emerald-700">
                    Siap Input Transaksi
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Input langsung pesanan pembeli
                  </div>
                </div>
              )}

              {/* Card 4: Karyawan / Tim */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
                  <span>Peran Akun</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900">
                  {isManager && 'Manajer'}
                  {isStaff && 'Kasir / Staf'}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {isManager && 'Lihat Rekapan & Download'}
                  {isStaff && 'Input Transaksi Penjualan'}
                </div>
              </div>
            </div>

            {/* Global Action Message (for Delete & Action feedback) */}
            {deleteTrxMessage && (
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
                  deleteTrxMessage.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  {deleteTrxMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  )}
                  {deleteTrxMessage.text}
                </div>
                <button onClick={() => setDeleteTrxMessage(null)}>
                  <X className="w-4 h-4 opacity-60 hover:opacity-100" />
                </button>
              </div>
            )}

            {/* Real-time Sales Banner for Staff / Kasir */}
            {isStaff && (
              <div className="bg-emerald-50 border border-emerald-200/80 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                    <ShoppingCart className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-emerald-950 text-base">Mode Kasir Aktif</h3>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      Setiap pesanan pelanggan dapat langsung dicatat ke pembukuan secara instan.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setShowSalesModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-600/20 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  Catat Penjualan Sekarang
                </button>
              </div>
            )}

            {/* Transaction History & Filter Section */}
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
              {/* Header & Controls */}
              <div className="p-6 border-b border-slate-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Riwayat Penjualan & Transaksi</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Daftar seluruh transaksi yang tercatat dalam operasional usaha Anda
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canDownloadRecap && (
                      <button
                        onClick={handleExportCSV}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                        title="Unduh rekapan tabel yang sedang tampil"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        Unduh Rekapan
                      </button>
                    )}

                    {isStaff && (
                      <button
                        onClick={() => setShowSalesModal(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold shadow-xs transition"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Tambah Penjualan
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter Bar: Month & Year Dropdowns */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <Filter className="w-3.5 h-3.5 text-emerald-600" />
                    Filter Periode:
                  </div>

                  {/* Month Dropdown */}
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white text-slate-800"
                  >
                    {monthOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {/* Year Dropdown */}
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white text-slate-800"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y === 'all' ? 'Semua Tahun' : `Tahun ${y}`}
                      </option>
                    ))}
                  </select>

                  {(selectedMonth !== 'all' || selectedYear !== 'all') && (
                    <button
                      onClick={() => {
                        setSelectedMonth('all');
                        setSelectedYear('all');
                      }}
                      className="text-xs text-emerald-600 font-semibold hover:underline"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              </div>

              {/* TOTAL ACCUMULATION BANNER (Enhancement 2) */}
              <div className="bg-emerald-50/70 border-b border-emerald-100 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                    Rp
                  </div>
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">
                      Total Akumulasi Transaksi (Sesuai Filter)
                    </span>
                    <span className="text-[11px] text-emerald-800">
                      {selectedMonth !== 'all' ? monthOptions.find((m) => m.value === selectedMonth)?.label : 'Semua Bulan'} &bull; {selectedYear !== 'all' ? `Tahun ${selectedYear}` : 'Semua Tahun'} ({filteredTransactions.length} transaksi)
                    </span>
                  </div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-emerald-900 font-mono">
                  Rp {filteredTotalSum.toLocaleString('id-ID')}
                </div>
              </div>

              {/* Table List */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                      <th className="py-3.5 px-6">No. Transaksi</th>
                      <th className="py-3.5 px-6">Waktu</th>
                      <th className="py-3.5 px-6">Pelanggan</th>
                      <th className="py-3.5 px-6">Keterangan</th>
                      <th className="py-3.5 px-6">Metode</th>
                      <th className="py-3.5 px-6 text-right">Nominal</th>
                      <th className="py-3.5 px-6">Kasir / Operator</th>
                      <th className="py-3.5 px-6 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          <Receipt className="w-8 h-8 mx-auto mb-2 opacity-40" />
                          Tidak ada transaksi pada periode yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-6 font-mono font-bold text-slate-900">
                            {t.nomor_transaksi}
                          </td>
                          <td className="py-3.5 px-6 text-slate-500 whitespace-nowrap">
                            {new Date(t.created_at).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-3.5 px-6 font-semibold text-slate-800">
                            {t.pelanggan || 'Pelanggan Umum'}
                          </td>
                          <td className="py-3.5 px-6 text-slate-700">
                            {t.deskripsi}
                          </td>
                          <td className="py-3.5 px-6">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {t.metode_bayar}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right font-mono font-bold text-emerald-700">
                            Rp {t.total.toLocaleString('id-ID')}
                          </td>
                          <td className="py-3.5 px-6 text-slate-600">
                            {t.pengguna?.nama_lengkap || 'Kasir'}
                          </td>
                          <td className="py-3.5 px-6 text-center">
                            <button
                              onClick={() => setDeleteTrxTarget(t)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition"
                              title="Hapus Transaksi Ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* MODAL: Catat Penjualan Baru (With Fixed Nominal Input) */}
      {showSalesModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Catat Penjualan Baru</h3>
                  <p className="text-[11px] text-slate-500">Input pesanan pelanggan secara langsung</p>
                </div>
              </div>
              <button
                onClick={() => setShowSalesModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {salesError && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {salesError}
              </div>
            )}

            {salesSuccess && (
              <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                {salesSuccess}
              </div>
            )}

            <form onSubmit={handleRecordSale} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Nama Pelanggan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Bpk. Rudi / Pelanggan Umum"
                  value={salesForm.pelanggan}
                  onChange={(e) => setSalesForm({ ...salesForm, pelanggan: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Item / Keterangan Penjualan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Paket Nasi Ayam Bakar 2 porsi"
                  value={salesForm.deskripsi}
                  onChange={(e) => setSalesForm({ ...salesForm, deskripsi: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {['Tunai', 'QRIS', 'Transfer Bank'].map((method) => {
                    const isSelected = salesForm.metode_bayar === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setSalesForm({ ...salesForm, metode_bayar: method })}
                        className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-bold transition text-center ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {method}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ROBUST NUMERIC INPUT (Fixes nominal input bug) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    Nominal Penjualan <span className="text-rose-500">*</span>
                  </label>
                  {salesForm.rawTotal && !isNaN(parseInt(salesForm.rawTotal, 10)) && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      = Rp {parseInt(salesForm.rawTotal, 10).toLocaleString('id-ID')}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    placeholder="Masukkan angka nominal (contoh: 50000)"
                    value={salesForm.rawTotal}
                    onChange={handleNominalChange}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSalesModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={salesSubmitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition flex items-center gap-1.5"
                >
                  {salesSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Konfirmasi Hapus Transaksi (Enhancement 3) */}
      {deleteTrxTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="font-extrabold text-base text-slate-900">Hapus Transaksi?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Apakah Anda yakin ingin menghapus transaksi <strong className="text-slate-800">{deleteTrxTarget.nomor_transaksi}</strong> bernilai <strong className="text-emerald-700">Rp {deleteTrxTarget.total.toLocaleString('id-ID')}</strong>?
              </p>
            </div>

            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => setDeleteTrxTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteTrxSubmitting}
                onClick={handleConfirmDeleteTransaction}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 flex items-center gap-1.5"
              >
                {deleteTrxSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
