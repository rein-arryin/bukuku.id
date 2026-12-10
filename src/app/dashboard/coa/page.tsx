'use client';

import { useEffect, useState, useMemo } from 'react';
import { escapeCsvCell } from '@/lib/csv';
import {
  FileSpreadsheet,
  PlusCircle,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  ShieldAlert,
  Download,
  Calendar,
  Landmark,
  Scale,
  Coins,
  Sparkles
} from 'lucide-react';
import { UserRole, JenisUsaha, KelompokAkun, SaldoNormal } from '@/lib/types';
import DashboardShell from '@/components/DashboardShell';

interface CoaItem {
  id: string;
  id_organisasi: string;
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: KelompokAkun;
  saldo_normal: SaldoNormal;
  saldo_awal: number;
  saldo: number;
  created_at: string;
}

interface UserData {
  id: string;
  id_organisasi: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
}

interface OrgData {
  id: string;
  nama_usaha: string;
  jenis_usaha: JenisUsaha;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export default function CoaPage() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [organisasi, setOrganisasi] = useState<OrgData | null>(null);

  // COA Data & Filter State
  const [accounts, setAccounts] = useState<CoaItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Accounting Period Filter State
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('2026');

  // Modal State for Add / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalForm, setModalForm] = useState({
    kode_akun: '',
    nama_akun: '',
    kelompok_akun: 'Aset' as KelompokAkun,
    saldo_normal: 'Debit' as SaldoNormal,
    saldo_awal: '0',
  });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Auto-balance State
  const [isBalancing, setIsBalancing] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<CoaItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Global Alert Message
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // 1. Fetch Session with timeout and safe fallback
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
          // RBAC check: Staff role cannot access COA
          if (data.user.role === 'Staff') {
            window.location.href = '/dashboard';
            return;
          }
          setUser(data.user);
          setOrganisasi(data.organisasi);
          loadAccounts();
          setLoading(false);
        } else {
          setAuthError(data.error || 'Sesi otentikasi tidak valid atau telah berakhir.');
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        const isAbort = err instanceof Error && err.name === 'AbortError';
        setAuthError(
          isAbort
            ? 'Koneksi ke server timeout (melebihi 6 detik). Silakan periksa koneksi DB.'
            : 'Gagal memverifikasi sesi dengan database.'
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

  const loadAccounts = async (m = selectedMonth, y = selectedYear) => {
    try {
      const res = await fetch(`/api/coa?month=${m}&year=${y}`);
      const data = await res.json();
      if (res.ok && data.accounts) {
        setAccounts(data.accounts);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Trigger refetch and recalculate balances when month or year filter changes
  useEffect(() => {
    if (!loading && user) {
      loadAccounts(selectedMonth, selectedYear);
    }
  }, [selectedMonth, selectedYear]);

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter((item) => {
      const matchCategory = selectedCategory === 'Semua' || item.kelompok_akun === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        q === '' ||
        item.kode_akun.toLowerCase().includes(q) ||
        item.nama_akun.toLowerCase().includes(q);
      return matchCategory && matchSearch;
    });
  }, [accounts, selectedCategory, searchQuery]);

  // Total Accumulation Calculations (Initial Balances by Category)
  const totalHartaAset = useMemo(() => {
    return accounts
      .filter((a) => a.kelompok_akun === 'Aset')
      .reduce((sum, a) => sum + (Number(a.saldo_awal) || 0), 0);
  }, [accounts]);

  const totalUtangLiabilitas = useMemo(() => {
    return accounts
      .filter((a) => a.kelompok_akun === 'Liabilitas')
      .reduce((sum, a) => sum + (Number(a.saldo_awal) || 0), 0);
  }, [accounts]);

  const totalModalEkuitas = useMemo(() => {
    return accounts
      .filter((a) => a.kelompok_akun === 'Ekuitas')
      .reduce((sum, a) => sum + (Number(a.saldo_awal) || 0), 0);
  }, [accounts]);

  // Target Equity for Auto-Balancing (Harta - Utang)
  const targetModalSeimbang = useMemo(() => {
    return totalHartaAset - totalUtangLiabilitas;
  }, [totalHartaAset, totalUtangLiabilitas]);

  // Balance Check: Harta (Aset) = Utang (Liabilitas) + Modal (Ekuitas)
  const selisihKeseimbangan = useMemo(() => {
    return Math.abs(totalHartaAset - (totalUtangLiabilitas + totalModalEkuitas));
  }, [totalHartaAset, totalUtangLiabilitas, totalModalEkuitas]);

  const isBalanced = useMemo(() => {
    return selisihKeseimbangan < 0.01;
  }, [selisihKeseimbangan]);

  // Statistics
  const stats = useMemo(() => {
    return {
      total: accounts.length,
      aset: accounts.filter((a) => a.kelompok_akun === 'Aset').length,
      liabilitas: accounts.filter((a) => a.kelompok_akun === 'Liabilitas').length,
      ekuitas: accounts.filter((a) => a.kelompok_akun === 'Ekuitas').length,
      pendapatan: accounts.filter((a) => a.kelompok_akun === 'Pendapatan').length,
      hpp: accounts.filter((a) => a.kelompok_akun === 'HPP').length,
      beban: accounts.filter((a) => a.kelompok_akun === 'Beban').length,
    };
  }, [accounts]);

  // Role permissions
  const canManage = user?.role === 'Owner' || user?.role === 'Manager';
  const canExport = user?.role === 'Owner' || user?.role === 'Manager';

  // Format active accounting period label
  const periodLabel = useMemo(() => {
    const monthText = selectedMonth === 'all' ? 'Semua Bulan' : MONTH_NAMES[parseInt(selectedMonth) - 1];
    const yearText = selectedYear === 'all' ? 'Semua Tahun' : selectedYear;
    return `${monthText} ${yearText}`;
  }, [selectedMonth, selectedYear]);

  // Handle open Add Modal (defaults to Debit for Aset)
  const handleOpenAdd = () => {
    setEditingId(null);
    setModalForm({
      kode_akun: '',
      nama_akun: '',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
      saldo_awal: '0',
    });
    setModalError('');
    setIsModalOpen(true);
  };

  // Handle open Edit Modal
  const handleOpenEdit = (item: CoaItem) => {
    setEditingId(item.id);
    setModalForm({
      kode_akun: item.kode_akun,
      nama_akun: item.nama_akun,
      kelompok_akun: item.kelompok_akun,
      saldo_normal: item.saldo_normal,
      saldo_awal: item.saldo_awal ? String(item.saldo_awal) : '0',
    });
    setModalError('');
    setIsModalOpen(true);
  };

  // Rule 1: Automatic Debit/Credit Mapping based on category
  const handleKelompokChange = (val: KelompokAkun) => {
    // Aset, Beban, HPP => Debit; Liabilitas, Ekuitas, Pendapatan => Kredit
    const autoSaldo: SaldoNormal = ['Aset', 'Beban', 'HPP'].includes(val) ? 'Debit' : 'Kredit';
    setModalForm({
      ...modalForm,
      kelompok_akun: val,
      saldo_normal: autoSaldo,
    });
  };

  // Rule 2: Auto-Balancing Initial Equity (Modal Awal Penyeimbang)
  const handleAutoBalance = async () => {
    setIsBalancing(true);
    try {
      // Find the primary equity account
      const modalAccount =
        accounts.find((a) => a.kode_akun === '3-1001') ||
        accounts.find((a) => a.kelompok_akun === 'Ekuitas' && a.nama_akun.toLowerCase().includes('modal')) ||
        accounts.find((a) => a.kelompok_akun === 'Ekuitas');

      if (!modalAccount) {
        throw new Error('Akun Modal Pemilik / Ekuitas tidak ditemukan pada daftar akun.');
      }

      // Calculate target initial equity: Total Aset - Total Liabilitas
      const targetSaldoAwal = Math.max(0, targetModalSeimbang);

      const res = await fetch('/api/coa', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: modalAccount.id,
          kode_akun: modalAccount.kode_akun,
          nama_akun: modalAccount.nama_akun,
          kelompok_akun: modalAccount.kelompok_akun,
          saldo_normal: modalAccount.saldo_normal,
          saldo_awal: targetSaldoAwal,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyeimbangkan modal awal.');
      }

      await loadAccounts();
      setFeedback({
        type: 'success',
        message: `Akun "${modalAccount.nama_akun}" berhasil diseimbangkan otomatis menjadi Rp ${targetSaldoAwal.toLocaleString('id-ID')},00. Pembukuan Anda kini 100% seimbang!`,
      });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyeimbangkan modal awal.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsBalancing(false);
    }
  };

  // Handle Submit Create / Update
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setFormSubmitting(true);

    try {
      const isEdit = Boolean(editingId);
      const url = '/api/coa';
      const method = isEdit ? 'PUT' : 'POST';

      // Always positive initial balance
      const parsedSaldoAwal = Math.abs(parseFloat(modalForm.saldo_awal) || 0);

      // Auto-assign normal balance based on category
      const autoSaldoNormal: SaldoNormal = ['Aset', 'Beban', 'HPP'].includes(modalForm.kelompok_akun)
        ? 'Debit'
        : 'Kredit';

      const payload = isEdit
        ? {
            id: editingId,
            ...modalForm,
            saldo_normal: autoSaldoNormal,
            saldo_awal: parsedSaldoAwal,
          }
        : {
            ...modalForm,
            saldo_normal: autoSaldoNormal,
            saldo_awal: parsedSaldoAwal,
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses akun.');
      }

      setIsModalOpen(false);
      setFeedback({ type: 'success', message: data.message });
      loadAccounts();
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem.';
      setModalError(msg);
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);

    try {
      const res = await fetch(`/api/coa?id=${deleteTarget.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menghapus akun.');
      }

      setDeleteTarget(null);
      setFeedback({ type: 'success', message: data.message });
      loadAccounts();
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus akun.';
      setFeedback({ type: 'error', message: msg });
      setDeleteTarget(null);
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Handle Export COA to CSV (Excel Compatible with UTF-8 BOM)
  const handleExportCOA = () => {
    if (filteredAccounts.length === 0) {
      alert('Tidak ada data akun untuk diekspor.');
      return;
    }

    const headers = [
      'Kode Akun',
      'Nama Akun',
      'Kelompok Akun',
      'Saldo Normal',
      'Saldo Awal (Rp)',
      'Saldo Berjalan (Rp)',
    ];

    const rows = filteredAccounts.map((a) => [
      escapeCsvCell(a.kode_akun),
      escapeCsvCell(a.nama_akun),
      escapeCsvCell(a.kelompok_akun),
      escapeCsvCell(a.saldo_normal),
      escapeCsvCell((a.saldo_awal || 0).toLocaleString('id-ID')),
      escapeCsvCell((a.saldo || 0).toLocaleString('id-ID')),
    ]);

    const summarySection = [
      [],
      ['"RINGKASAN PERSAMAAN AKUNTANSI SALDO AWAL"'],
      ['"Total Harta (Aset)"', `"${totalHartaAset.toLocaleString('id-ID')}"`],
      ['"Total Utang (Liabilitas)"', `"${totalUtangLiabilitas.toLocaleString('id-ID')}"`],
      ['"Modal Bersih (Ekuitas)"', `"${totalModalEkuitas.toLocaleString('id-ID')}"`],
      [
        '"Status Keseimbangan"',
        isBalanced ? '"SEIMBANG (Harta = Utang + Modal)"' : `"SELISIH Rp ${selisihKeseimbangan.toLocaleString('id-ID')}"`,
      ],
      [],
      [`"Diekspor oleh: ${user?.nama_lengkap} (${user?.role})"`],
      [`"Waktu Ekspor: ${new Date().toLocaleString('id-ID')}"`],
    ];

    const csvContent =
      '\uFEFF' + // UTF-8 BOM
      `${escapeCsvCell('REKAPAN DAFTAR AKUN (COA) - BUKUKU.ID')}\n` +
      `${escapeCsvCell(`Nama Usaha: ${organisasi?.nama_usaha} (${organisasi?.jenis_usaha})`)}\n` +
      `${escapeCsvCell(`Periode: ${periodLabel}`)}\n\n` +
      [headers.join(','), ...rows.map((r) => r.join(',')), ...summarySection.map((s) => s.join(','))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeOrgName = (organisasi?.nama_usaha || 'UMKM').replace(/[^a-zA-Z0-9]/g, '_');
    link.download = `BukuKu_Daftar_Akun_${safeOrgName}_${selectedMonth}_${selectedYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Error Fallback UI
  if (authError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Akses Bagan Akun Terkendala</h2>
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
              Reset Sesi & Masuk Kembali
            </button>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
            >
              Coba Muat Ulang Halaman
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading Indicator
  if (loading || !user || !organisasi) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm max-w-sm w-full mx-4">
          <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-800">Memuat Daftar Akun...</p>
          <p className="text-xs text-slate-500 mt-1">Mengambil rekening pembukuan usaha</p>
        </div>
      </div>
    );
  }

  if (user.role === 'Staff') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Akses Dibatasi</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Halaman Daftar Akun hanya dapat diakses oleh Pemilik (Owner) dan Manajer. Staf / Kasir diarahkan untuk mencatat transaksi penjualan.
            </p>
          </div>
          <button
            onClick={() => { window.location.href = '/dashboard'; }}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition"
          >
            Kembali ke Ringkasan Usaha
          </button>
        </div>
      </div>
    );
  }

  const categoryPills: Array<{ label: string; value: string; count: number }> = [
    { label: 'Semua', value: 'Semua', count: stats.total },
    { label: 'Aset', value: 'Aset', count: stats.aset },
    { label: 'Liabilitas', value: 'Liabilitas', count: stats.liabilitas },
    { label: 'Ekuitas', value: 'Ekuitas', count: stats.ekuitas },
    { label: 'Pendapatan', value: 'Pendapatan', count: stats.pendapatan },
    { label: 'HPP', value: 'HPP', count: stats.hpp },
    { label: 'Beban', value: 'Beban', count: stats.beban },
  ];

  const getKelompokBadge = (kelompok: KelompokAkun) => {
    switch (kelompok) {
      case 'Aset':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Liabilitas':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Ekuitas':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'Pendapatan':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'HPP':
        return 'bg-orange-50 text-orange-800 border-orange-200';
      case 'Beban':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Daftar Akun' }]}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
          <div>
            <div className="flex items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                <FileSpreadsheet className="w-6 h-6" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                    Daftar Akun & Saldo Awal
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Bagan Akun UMKM
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pengaturan rekening pembukuan dan modal awal untuk <strong>{organisasi.nama_usaha}</strong> ({organisasi.jenis_usaha})
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canExport && (
              <button
                onClick={handleExportCOA}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs shadow-xs transition"
                title="Download Rekapan COA & Saldo Awal ke format CSV/Excel"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>Unduh Rekapan</span>
              </button>
            )}

            {canManage && (
              <button
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition group"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Tambah Akun Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Global Feedback Alert */}
        {feedback && (
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600" />
              )}
              {feedback.message}
            </div>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4 opacity-60 hover:opacity-100" />
            </button>
          </div>
        )}

        {/* BALANCE STATUS INDICATOR BANNER */}
        <div
          className={`rounded-3xl p-5 sm:p-6 border transition shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            isBalanced
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-amber-50/80 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <span
              className={`p-2.5 rounded-2xl flex-shrink-0 ${
                isBalanced
                  ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-100 text-amber-700 border border-amber-300'
              }`}
            >
              {isBalanced ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <Scale className="w-6 h-6" />
              )}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    isBalanced
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {isBalanced ? '🟢 Saldo Awal Seimbang' : `🟡 Selisih Rp ${selisihKeseimbangan.toLocaleString('id-ID')},00`}
                </span>
                <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">
                  Persamaan: Harta = Utang + Modal
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {isBalanced ? (
                  <>
                    Semua saldo awal akun Anda sudah sesuai standar akuntansi: Total Harta (
                    <strong>Rp {totalHartaAset.toLocaleString('id-ID')}</strong>) sama persis dengan Utang + Modal.
                  </>
                ) : (
                  <>
                    Saldo awal belum seimbang. Harta (
                    <strong>Rp {totalHartaAset.toLocaleString('id-ID')}</strong>) berbeda{' '}
                    <strong>Rp {selisihKeseimbangan.toLocaleString('id-ID')},00</strong> dengan total Utang + Modal (
                    <strong>Rp {(totalUtangLiabilitas + totalModalEkuitas).toLocaleString('id-ID')}</strong>).
                  </>
                )}
              </p>
            </div>
          </div>

          {/* 1-Click Auto-Balance Button */}
          {canManage && !isBalanced && (
            <button
              onClick={handleAutoBalance}
              disabled={isBalancing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md shadow-amber-600/20 transition flex-shrink-0"
            >
              {isBalancing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Seimbangkan Otomatis (1-Klik)</span>
            </button>
          )}

          {isBalanced && (
            <div className="hidden lg:flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-100/70 px-3 py-1.5 rounded-xl border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Pembukuan Siap Pakai</span>
            </div>
          )}
        </div>

        {/* 3 CLEAN SUMMARY CARDS (Non-Accountant Friendly) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Card 1: Total Harta (Aset) */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <Landmark className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Harta (Aset)
              </p>
              <h3 className="text-xl font-extrabold text-slate-900 truncate mt-0.5 font-mono">
                Rp {totalHartaAset.toLocaleString('id-ID')},00
              </h3>
              <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                Kas, Bank, Piutang & Perlengkapan ({stats.aset} akun)
              </p>
            </div>
          </div>

          {/* Card 2: Total Utang (Liabilitas) */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
              <Scale className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Utang (Liabilitas)
              </p>
              <h3 className="text-xl font-extrabold text-slate-900 truncate mt-0.5 font-mono">
                Rp {totalUtangLiabilitas.toLocaleString('id-ID')},00
              </h3>
              <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                Kewajiban usaha & pinjaman ({stats.liabilitas} akun)
              </p>
            </div>
          </div>

          {/* Card 3: Modal Bersih (Ekuitas) */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0">
              <Coins className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Modal Bersih (Ekuitas)
              </p>
              <h3 className="text-xl font-extrabold text-slate-900 truncate mt-0.5 font-mono">
                Rp {totalModalEkuitas.toLocaleString('id-ID')},00
              </h3>
              <p className="text-[11px] text-purple-600 font-medium mt-0.5">
                Modal awal pemilik usaha ({stats.ekuitas} akun)
              </p>
            </div>
          </div>
        </div>

        {/* Period Filter & Category Controls */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-100">
            {/* Accounting Period Selectors */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500 font-semibold mr-1">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <span>Periode Akuntansi:</span>
              </div>

              {/* Month Dropdown */}
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">Semua Bulan</option>
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={String(idx + 1)}>
                    {name}
                  </option>
                ))}
              </select>

              {/* Year Dropdown */}
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="py-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">Semua Tahun</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
              </select>

              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                {periodLabel}
              </span>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari kode atau nama rekening..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {categoryPills.map((cat) => {
              const isSelected = selectedCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isSelected ? 'bg-emerald-700/60 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chart of Accounts Data Table */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-6">Kode Akun</th>
                  <th className="py-3.5 px-6">Nama Akun</th>
                  <th className="py-3.5 px-6">Kelompok</th>
                  <th className="py-3.5 px-6">Posisi Saldo</th>
                  <th className="py-3.5 px-6 text-right">Saldo Awal (Rp)</th>
                  <th className="py-3.5 px-6 text-right">Saldo Berjalan (Rp)</th>
                  {canManage && <th className="py-3.5 px-6 text-center">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 7 : 6} className="py-12 text-center text-slate-400">
                      <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Tidak ada akun yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-6 font-mono font-bold text-slate-900">
                        {item.kode_akun}
                      </td>
                      <td className="py-3.5 px-6 font-semibold text-slate-800">
                        {item.nama_akun}
                      </td>
                      <td className="py-3.5 px-6">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getKelompokBadge(item.kelompok_akun)}`}>
                          {item.kelompok_akun}
                        </span>
                      </td>
                      <td className="py-3.5 px-6">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            item.saldo_normal === 'Debit'
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          }`}
                        >
                          {item.saldo_normal}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-slate-700 font-semibold">
                        Rp {(item.saldo_awal || 0).toLocaleString('id-ID')},00
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-slate-900 font-bold">
                        Rp {(item.saldo || 0).toLocaleString('id-ID')},00
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-6 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenEdit(item)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                              title="Ubah Akun & Saldo Awal"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition"
                              title="Hapus Akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50/60 border-t border-slate-100 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Menampilkan <strong>{filteredAccounts.length}</strong> dari total <strong>{accounts.length}</strong> akun pembukuan
            </span>
            <div className="flex items-center gap-3">
              <span className="text-slate-500 font-mono text-[11px]">
                Harta: <strong>Rp {totalHartaAset.toLocaleString('id-ID')}</strong> | Utang + Modal: <strong>Rp {(totalUtangLiabilitas + totalModalEkuitas).toLocaleString('id-ID')}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: Add / Edit Account (100% Non-Accountant Friendly) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                {editingId ? 'Ubah Akun & Saldo Awal' : 'Tambah Akun Rekening Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {modalError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
              {/* Category Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Kategori Akun <span className="text-rose-500">*</span>
                </label>
                <select
                  value={modalForm.kelompok_akun}
                  onChange={(e) => handleKelompokChange(e.target.value as KelompokAkun)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                >
                  <option value="Aset">Aset (Harta: Kas, Bank, Piutang, Inventaris)</option>
                  <option value="Liabilitas">Liabilitas (Utang & Kewajiban Usaha)</option>
                  <option value="Ekuitas">Ekuitas (Modal Awal & Laba Ditahan)</option>
                  <option value="Pendapatan">Pendapatan (Penjualan & Omzet Jasa)</option>
                  <option value="HPP">HPP (Harga Pokok Penjualan / Biaya Produk)</option>
                  <option value="Beban">Beban (Biaya Operasional, Gaji, Listrik)</option>
                </select>
              </div>

              {/* Account Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Kode Akun <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 1-1008, 6-1009"
                  value={modalForm.kode_akun}
                  onChange={(e) => setModalForm({ ...modalForm, kode_akun: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                />
              </div>

              {/* Account Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Nama Akun <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Kas Kecil Outlet 2, Beban Wifi"
                  value={modalForm.nama_akun}
                  onChange={(e) => setModalForm({ ...modalForm, nama_akun: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Saldo Awal (Rp): Positif saja, auto-assigned */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    Nominal Saldo Awal (Rp)
                  </label>
                  <span className="text-[11px] text-slate-400">Hanya angka positif</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={modalForm.saldo_awal}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9]/g, '');
                      setModalForm({ ...modalForm, saldo_awal: clean });
                    }}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                {modalForm.saldo_awal && parseInt(modalForm.saldo_awal, 10) > 0 ? (
                  <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                    Terbaca: Rp {parseInt(modalForm.saldo_awal, 10).toLocaleString('id-ID')},00
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Isi 0 jika tidak ada saldo awal akun pada pembukuan ini.
                  </p>
                )}
              </div>

              {/* Rule 1: Automatic Debit/Credit Position Info for Non-Accountants */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Posisi Pembukuan Otomatis
                  </p>
                  <p className="text-xs font-bold text-slate-800 mt-0.5">
                    {modalForm.saldo_normal === 'Debit' ? 'Debit (Harta & Biaya)' : 'Kredit (Utang, Modal & Omzet)'}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                    modalForm.saldo_normal === 'Debit'
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                  }`}
                >
                  Otomatis {modalForm.saldo_normal}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition flex items-center gap-1.5"
                >
                  {formSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingId ? 'Simpan Perubahan' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirm Delete */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="font-extrabold text-base text-slate-900">Konfirmasi Hapus Akun</h3>
              <p className="text-xs text-slate-500 mt-1">
                Apakah Anda yakin ingin menghapus akun{' '}
                <strong className="text-slate-800">
                  {deleteTarget.kode_akun} - {deleteTarget.nama_akun}
                </strong>
                ?
              </p>
            </div>

            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 flex items-center gap-1.5"
              >
                {deleteSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
