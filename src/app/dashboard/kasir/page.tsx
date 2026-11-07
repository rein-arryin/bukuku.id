'use client';

import { useEffect, useState, useMemo } from 'react';
import {
  ShoppingCart,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Receipt,
  CreditCard,
  Banknote,
  QrCode,
  User,
  Clock,
  Printer,
  Sparkles,
  ShieldAlert
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import DashboardNavbar from '@/components/DashboardNavbar';

interface LineItem {
  id: string;
  deskripsi_item: string;
  kuantitas: number;
  harga_satuan: number;
  subtotal: number;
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

interface RecentTx {
  id: string;
  nomor_transaksi: string;
  tanggal: string;
  tipe: string;
  deskripsi: string;
  pelanggan: string | null;
  metode_bayar: string;
  total_bayar: number;
  total: number;
  jurnal?: {
    nomor_jurnal: string;
  };
}

export default function KasirPage() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [organisasi, setOrganisasi] = useState<OrgData | null>(null);

  // Form State: Strictly locked to sales/income entries (Penjualan) suited for Staff operations
  const [pelanggan, setPelanggan] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [catatan, setCatatan] = useState('');
  const [items, setItems] = useState<LineItem[]>([
    { id: '1', deskripsi_item: '', kuantitas: 1, harga_satuan: 0, subtotal: 0 },
  ]);

  // Submission & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [lastSuccessTx, setLastSuccessTx] = useState<{
    nomor_transaksi: string;
    nomor_jurnal?: string;
    total: number;
    tanggal: string;
    items: LineItem[];
    pelanggan: string;
    metode_bayar: string;
  } | null>(null);

  // Recent Transactions for Today
  const [recentTransactions, setRecentTransactions] = useState<RecentTx[]>([]);

  // 1. Authenticate & load initial data with RBAC check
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
          // RBAC Check: Exclusively accessible to Staff role
          if (data.user.role !== 'Staff') {
            setUser(data.user);
            setOrganisasi(data.organisasi);
            setLoading(false);
            return;
          }

          setUser(data.user);
          setOrganisasi(data.organisasi);
          loadTodayTransactions();
          setLoading(false);
        } else {
          setAuthError(data.error || 'Sesi otentikasi tidak valid.');
          setLoading(false);
        }
      } catch {
        if (!isMounted) return;
        setAuthError('Gagal memverifikasi sesi login dengan server.');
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

  const loadTodayTransactions = async () => {
    try {
      const today = new Date();
      const month = String(today.getMonth() + 1);
      const year = String(today.getFullYear());
      const res = await fetch(`/api/transaksi?month=${month}&year=${year}`);
      const data = await res.json();
      if (res.ok && data.transactions) {
        setRecentTransactions(data.transactions);
      }
    } catch (err) {
      console.error('Error loading transactions:', err);
    }
  };

  // Robust Line Items Handlers (Fixes Qty & Subtotal bug)
  const handleItemDescriptionChange = (id: string, text: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, deskripsi_item: text } : item))
    );
  };

  const handleQtyChange = (id: string, newQty: number | string) => {
    let parsed: number;
    if (typeof newQty === 'string') {
      const clean = newQty.replace(/[^0-9]/g, '');
      parsed = clean === '' ? 1 : parseInt(clean, 10);
    } else {
      parsed = newQty;
    }
    const safeQty = isNaN(parsed) || parsed < 1 ? 1 : parsed;

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const price = Number(item.harga_satuan) || 0;
        const sub = safeQty * price;
        return {
          ...item,
          kuantitas: safeQty,
          subtotal: isNaN(sub) ? 0 : sub,
        };
      })
    );
  };

  const handlePriceChange = (id: string, newPrice: string | number) => {
    let parsed: number;
    if (typeof newPrice === 'string') {
      const clean = newPrice.replace(/[^0-9]/g, '');
      parsed = clean === '' ? 0 : parseFloat(clean);
    } else {
      parsed = newPrice;
    }
    const safePrice = isNaN(parsed) || parsed < 0 ? 0 : parsed;

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const qty = Number(item.kuantitas) || 1;
        const sub = qty * safePrice;
        return {
          ...item,
          harga_satuan: safePrice,
          subtotal: isNaN(sub) ? 0 : sub,
        };
      })
    );
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        deskripsi_item: '',
        kuantitas: 1,
        harga_satuan: 0,
        subtotal: 0,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) {
      setItems([{ id: String(Date.now()), deskripsi_item: '', kuantitas: 1, harga_satuan: 0, subtotal: 0 }]);
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  // Grand Total calculation
  const grandTotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const q = Number(item.kuantitas) || 1;
      const p = Number(item.harga_satuan) || 0;
      return sum + (q * p);
    }, 0);
  }, [items]);

  // Today's total sales
  const todayRevenue = useMemo(() => {
    return recentTransactions
      .filter((t) => t.tipe === 'Penjualan')
      .reduce((sum, t) => sum + (Number(t.total_bayar || t.total) || 0), 0);
  }, [recentTransactions]);

  // Quick preset items based on business type
  const quickPresets = useMemo(() => {
    const jenis = organisasi?.jenis_usaha || 'Jasa';
    if (jenis === 'Jasa') {
      return ['Jasa Konsultasi Desain', 'Jasa Pemasangan & Servis', 'Biaya Layanan Maintenance', 'Paket Jasa Bulanan'];
    }
    if (jenis === 'Dagang') {
      return ['Paket Produk Retail A', 'Penjualan Aksesoris', 'Produk Promo Spesial', 'Barang Konsumen'];
    }
    return ['Produk Jadi Hasil Produksi', 'Pesanan Kustom Pelanggan', 'Paket Grosir'];
  }, [organisasi]);

  const handleApplyPreset = (presetName: string) => {
    if (items.length === 1 && items[0].deskripsi_item.trim() === '') {
      handleItemDescriptionChange(items[0].id, presetName);
    } else {
      setItems((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          deskripsi_item: presetName,
          kuantitas: 1,
          harga_satuan: 0,
          subtotal: 0,
        },
      ]);
    }
  };

  // Handle Form Submission
  const handleSubmitTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (grandTotal <= 0) {
      setFeedback({ type: 'error', message: 'Total transaksi harus lebih besar dari Rp 0.' });
      return;
    }

    const validItems = items.filter((it) => it.deskripsi_item.trim() !== '');
    if (validItems.length === 0) {
      setFeedback({ type: 'error', message: 'Harap isi minimal 1 item deskripsi pesanan penjualan.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const mainDescription =
        validItems.length === 1
          ? validItems[0].deskripsi_item
          : `${validItems[0].deskripsi_item} (+${validItems.length - 1} item lainnya)`;

      const payload = {
        tipe: 'Penjualan', // Strictly sales/income entry
        deskripsi: mainDescription,
        pelanggan: pelanggan.trim() || 'Pelanggan Umum',
        metode_bayar: metodeBayar,
        total_bayar: grandTotal,
        total: grandTotal,
        catatan: catatan.trim() || undefined,
        items: validItems.map((it) => {
          const q = Number(it.kuantitas) || 1;
          const p = Number(it.harga_satuan) || 0;
          return {
            deskripsi_item: it.deskripsi_item.trim(),
            kuantitas: q,
            harga_satuan: p,
            subtotal: q * p,
          };
        }),
      };

      const res = await fetch('/api/transaksi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan transaksi.');
      }

      setLastSuccessTx({
        nomor_transaksi: data.transaksi.nomor_transaksi,
        nomor_jurnal: data.jurnal?.nomor_jurnal,
        total: grandTotal,
        tanggal: new Date().toLocaleDateString('id-ID'),
        items: validItems,
        pelanggan: payload.pelanggan,
        metode_bayar: metodeBayar,
      });

      // Reset Form for next order
      setItems([{ id: String(Date.now()), deskripsi_item: '', kuantitas: 1, harga_satuan: 0, subtotal: 0 }]);
      setCatatan('');
      setPelanggan('');

      setFeedback({
        type: 'success',
        message: `Transaksi Penjualan ${data.transaksi.nomor_transaksi} berhasil dicatat & jurnal otomatis SAK EMKM terbentuk!`,
      });

      loadTodayTransactions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  // Auth Error fallback
  if (authError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Sesi Terkendala</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{authError}</p>
          </div>
          <button
            onClick={() => { window.location.href = '/login'; }}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition"
          >
            Masuk Kembali
          </button>
        </div>
      </div>
    );
  }

  // Loading state
  if (loading || !user || !organisasi) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm max-w-sm w-full mx-4">
          <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-800">Menyiapkan Mesin Kasir...</p>
          <p className="text-xs text-slate-500 mt-1">Memverifikasi hak akses pengguna</p>
        </div>
      </div>
    );
  }

  // RBAC RESTRICTION: Exclusive to Staff
  if (user.role !== 'Staff') {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-20">
        <DashboardNavbar user={user} organisasi={organisasi} />
        <main className="max-w-2xl mx-auto px-4 pt-16 text-center">
          <div className="bg-white p-8 sm:p-10 rounded-3xl border border-slate-200/80 shadow-xl space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-200">
                Akses Dibatasi (RBAC)
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 mt-2">
                Halaman Kasir Khusus untuk Staff / Kasir
              </h2>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Akun Anda memiliki hak akses <strong>{user.role}</strong>. Modul kasir operasional real-time ini dikhususkan bagi karyawan dengan role <strong>Staff / Kasir</strong> untuk melayani pesanan pelanggan.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
              <a
                href="/dashboard"
                className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition"
              >
                Buka Ringkasan Usaha
              </a>
              <a
                href="/dashboard/laporan"
                className="py-2.5 px-5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
              >
                Buka Laporan Keuangan
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-20">
      <DashboardNavbar user={user} organisasi={organisasi} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-3.5">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShoppingCart className="w-7 h-7" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  Kasir & Input Penjualan
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Real-Time Staf
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Pencatatan pesanan penjualan dan kas masuk untuk <strong>{organisasi.nama_usaha}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200/80">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Kasir Bertugas</p>
              <p className="text-xs font-bold text-slate-800">{user.nama_lengkap} (Staf / Kasir)</p>
            </div>
          </div>
        </div>

        {/* Global Alert Notification */}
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
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4 opacity-60 hover:opacity-100" />
            </button>
          </div>
        )}

        {/* SUCCESS RECEIPT BANNER (Print Ready) */}
        {lastSuccessTx && (
          <div className="bg-emerald-900 text-white rounded-3xl p-6 shadow-xl border border-emerald-700/50 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center text-emerald-300 flex-shrink-0">
                <Receipt className="w-8 h-8" />
              </div>
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                  Penjualan Berhasil Dicatat
                </span>
                <h3 className="text-xl font-extrabold tracking-tight mt-1">
                  {lastSuccessTx.nomor_transaksi}
                </h3>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Jurnal Otomatis: <strong className="text-white">{lastSuccessTx.nomor_jurnal || 'Tersimpan'}</strong> | Pembayaran: {lastSuccessTx.metode_bayar}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-950 font-bold text-xs shadow-md hover:bg-emerald-50 transition"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Struk Transaksi</span>
              </button>
              <button
                onClick={() => setLastSuccessTx(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* MAIN CASHIER GRID: Form (Left) & Live Cart / Today's Feed (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Transaction Input Form (8 Cols) */}
          <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
            {/* 1. Transaction Type Banner (Strictly Penjualan / Pendapatan) */}
            <div className="flex items-center justify-between p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl">
              <div>
                <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">
                  Jenis Transaksi Kasir
                </p>
                <p className="text-xs font-extrabold text-emerald-950 mt-0.5">
                  Penjualan / Pendapatan Omzet (Kas Masuk)
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white shadow-xs">
                Penjualan Aktif
              </span>
            </div>

            {/* 2. Customer & Payment Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Nama Pelanggan</span>
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Ibu Rina, Bapak Budi, atau Pelanggan Umum"
                  value={pelanggan}
                  onChange={(e) => setPelanggan(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                  <span>Metode Pembayaran</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'Tunai', icon: Banknote },
                    { id: 'Transfer Bank', icon: CreditCard },
                    { id: 'QRIS', icon: QrCode },
                  ].map((m) => {
                    const isSelected = metodeBayar === m.id;
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetodeBayar(m.id)}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{m.id}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quick Presets Recommendation */}
            <div>
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Item Cepat ({organisasi.jenis_usaha}):</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-[11px] font-medium text-slate-600 border border-slate-200/70 transition"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Line Items Table (Fixes Qty & Subtotal dynamic recalculation) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Rincian Item Penjualan
                </label>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tambah Item</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Item / Layanan</th>
                      <th className="py-2.5 px-2 w-28 text-center">Jumlah (Qty)</th>
                      <th className="py-2.5 px-3 w-36 text-right">Harga Satuan (Rp)</th>
                      <th className="py-2.5 px-3 w-36 text-right">Subtotal (Rp)</th>
                      <th className="py-2.5 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            required
                            placeholder={`Contoh: Item Penjualan #${idx + 1}`}
                            value={item.deskripsi_item}
                            onChange={(e) => handleItemDescriptionChange(item.id, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {/* Stepper with - and + buttons for bulletproof Qty handling */}
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item.id, Math.max(1, (Number(item.kuantitas) || 1) - 1))}
                              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition select-none"
                            >
                              -
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={item.kuantitas}
                              onChange={(e) => handleQtyChange(item.id, e.target.value)}
                              className="w-11 px-1 py-1 rounded-lg border border-slate-200 text-xs text-center font-mono font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item.id, (Number(item.kuantitas) || 1) + 1)}
                              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition select-none"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={item.harga_satuan ? item.harga_satuan : ''}
                            onChange={(e) => handlePriceChange(item.id, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-right font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                          Rp {((Number(item.kuantitas) || 1) * (Number(item.harga_satuan) || 0)).toLocaleString('id-ID')},00
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Hapus baris item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Catatan Tambahan */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Pesanan (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Meja 4, Bawa pulang, atau Pembayaran lunas"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>

            {/* SAK EMKM Automated Engine Info */}
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 text-xs flex items-center justify-between">
              <div>
                <p className="font-bold text-emerald-900">
                  ⚡ Mesin Jurnal Otomatis SAK EMKM
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Debit: Kas/Bank Utama | Kredit: Pendapatan Usaha Penjualan
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-extrabold uppercase">
                Otomatis Seimbang
              </span>
            </div>

            {/* Submit Action */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSubmitTransaction}
                disabled={submitting || grandTotal <= 0}
                className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/30 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
                <span>Simpan Pesanan Kasir (Rp {grandTotal.toLocaleString('id-ID')})</span>
              </button>
            </div>
          </div>

          {/* RIGHT: Live Summary & Today's Transaction Feed (4 Cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Grand Total Widget */}
            <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-md border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                  Total Tagihan Kasir
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {metodeBayar}
                </span>
              </div>

              <div>
                <p className="text-3xl font-extrabold font-mono tracking-tight text-emerald-400">
                  Rp {grandTotal.toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  {items.length} item pesanan aktif
                </p>
              </div>

              <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-400 flex items-center justify-between">
                <span>Omzet Penjualan Hari Ini:</span>
                <span className="font-mono font-bold text-white">
                  Rp {todayRevenue.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {/* Today's Transactions Stream */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-bold text-sm text-slate-900">Penjualan Hari Ini</h3>
                </div>
                <span className="text-[11px] text-slate-400 font-semibold">
                  {recentTransactions.length} transaksi
                </span>
              </div>

              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto pr-1">
                {recentTransactions.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Belum ada transaksi penjualan dicatat hari ini.
                  </p>
                ) : (
                  recentTransactions.slice(0, 10).map((t) => (
                    <div key={t.id} className="py-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded-md text-[9px] font-extrabold bg-emerald-50 text-emerald-700">
                            {t.tipe}
                          </span>
                          <p className="font-mono text-[11px] font-bold text-slate-800 truncate">
                            {t.nomor_transaksi}
                          </p>
                        </div>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {t.deskripsi}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {t.pelanggan || 'Pelanggan Umum'} • {t.metode_bayar}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          Rp {(t.total_bayar || t.total || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
