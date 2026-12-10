'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ShoppingCart,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Receipt,
  CreditCard,
  Banknote,
  QrCode,
  User,
  Clock,
  Printer,
  Sparkles,
  Package,
  RefreshCw,
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import DashboardShell from '@/components/DashboardShell';
import { getRoleDisplayLabel } from '@/lib/rbac-access';
import ConfirmModal from '@/components/ConfirmModal';
import FeedbackModal, { FeedbackModalDetail } from '@/components/FeedbackModal';

interface LineItem {
  id: string;
  deskripsi_item: string;
  kuantitas: number;
  harga_satuan: number;
  subtotal: number;
  // Hanya terisi bila item dikaitkan ke master Barang (Dagang/Manufaktur)
  id_barang?: string;
  kode_barang?: string;
  satuan?: string;
}

interface BarangOption {
  id: string;
  kode_barang: string;
  nama_barang: string;
  satuan: string;
  harga_beli: number;
  stok: number;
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

  // Master Barang hanya dipakai untuk usaha yang punya persediaan (Dagang/Manufaktur)
  const [barangList, setBarangList] = useState<BarangOption[]>([]);
  const [barangLoading, setBarangLoading] = useState(false);
  const inventoryEnabled =
    organisasi?.jenis_usaha === 'Dagang' || organisasi?.jenis_usaha === 'Manufaktur';

  // Form State: Strictly locked to sales/income entries (Penjualan) suited for Staff operations
  const [pelanggan, setPelanggan] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [catatan, setCatatan] = useState('');
  const [items, setItems] = useState<LineItem[]>([
    { id: '1', deskripsi_item: '', kuantitas: 1, harga_satuan: 0, subtotal: 0 },
  ]);

  // Submission & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveResult, setSaveResult] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    details?: FeedbackModalDetail[];
  } | null>(null);
  const [lastSuccessTx, setLastSuccessTx] = useState<{
    nomor_transaksi: string;
    nomor_jurnal?: string;
    total: number;
    hpp_tercatat?: number;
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
          setUser(data.user);
          setOrganisasi(data.organisasi);
          loadTodayTransactions();
          if (data.organisasi?.jenis_usaha && data.organisasi.jenis_usaha !== 'Jasa') {
            loadBarang();
          }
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

  const loadBarang = async () => {
    setBarangLoading(true);
    try {
      const res = await fetch('/api/master/barang?activeOnly=true', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setBarangList(data.items as BarangOption[]);
      }
    } catch (err) {
      console.error('Error loading master barang:', err);
    } finally {
      setBarangLoading(false);
    }
  };

  // Robust Line Items Handlers (Fixes Qty & Subtotal bug)
  const handleItemDescriptionChange = (id: string, text: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, deskripsi_item: text } : item))
    );
  };

  // Mengaitkan baris item ke produk master, supaya HPP & stok otomatis tercatat
  const handleSelectProduct = (id: string, barangId: string) => {
    const product = barangList.find((b) => b.id === barangId) || null;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              id_barang: product?.id,
              kode_barang: product?.kode_barang,
              satuan: product?.satuan,
              deskripsi_item: product ? product.nama_barang : '',
            }
          : item
      )
    );
  };

  const handleQtyChange = (id: string, newQty: number | string) => {
    let parsed: number;
    if (typeof newQty === 'string') {
      const clean = newQty.replace(/[^0-9]/g, '');
      parsed = clean === '' ? 0 : parseInt(clean, 10);
    } else {
      parsed = newQty;
    }
    const safeQty = isNaN(parsed) || parsed < 0 ? 0 : parsed;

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

  const barangById = useMemo(() => {
    const map = new Map<string, BarangOption>();
    for (const b of barangList) {
      map.set(b.id, b);
    }
    return map;
  }, [barangList]);

  const cartQtyByBarangId = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (!item.id_barang) continue;
      const q = Number(item.kuantitas) || 1;
      map.set(item.id_barang, (map.get(item.id_barang) || 0) + q);
    }
    return map;
  }, [items]);

  // Jumlah item valid & estimasi HPP (untuk Dagang/Manufaktur)
  const validItemCount = useMemo(
    () =>
      inventoryEnabled
        ? items.filter((it) => Boolean(it.id_barang)).length
        : items.filter((it) => it.deskripsi_item.trim() !== '').length,
    [inventoryEnabled, items]
  );

  const estimatedHpp = useMemo(() => {
    if (!inventoryEnabled) return 0;
    return items.reduce((sum, item) => {
      if (!item.id_barang) return sum;
      const product = barangById.get(item.id_barang);
      if (!product) return sum;
      const q = Number(item.kuantitas) || 1;
      return sum + Math.round(q * (product.harga_beli || 0) * 100) / 100;
    }, 0);
  }, [inventoryEnabled, items, barangById]);

  const estimatedGrossProfit = useMemo(
    () => (inventoryEnabled ? grandTotal - estimatedHpp : grandTotal),
    [inventoryEnabled, grandTotal, estimatedHpp]
  );

  // Quick preset items for Jasa (non-inventory)
  const quickPresets = useMemo(() => {
    const jenis = organisasi?.jenis_usaha || 'Jasa';
    if (jenis === 'Jasa') {
      return ['Jasa Konsultasi Desain', 'Jasa Pemasangan & Servis', 'Biaya Layanan Maintenance', 'Paket Jasa Bulanan'];
    }
    return [];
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

  // Pilih produk cepat dari master Barang (Dagang/Manufaktur)
  const handleApplyProductPreset = (product: BarangOption) => {
    setItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.id_barang === product.id);
      if (existingIdx !== -1) {
        return prev.map((it, idx) => {
          if (idx !== existingIdx) return it;
          const nextQty = (Number(it.kuantitas) || 1) + 1;
          const price = Number(it.harga_satuan) || 0;
          return { ...it, kuantitas: nextQty, subtotal: nextQty * price };
        });
      }
      if (prev.length === 1 && !prev[0].id_barang && prev[0].deskripsi_item.trim() === '') {
        const qty = Number(prev[0].kuantitas) || 1;
        const price = Number(prev[0].harga_satuan) || 0;
        return [
          {
            ...prev[0],
            id_barang: product.id,
            kode_barang: product.kode_barang,
            satuan: product.satuan,
            deskripsi_item: product.nama_barang,
            subtotal: qty * price,
          },
        ];
      }
      return [
        ...prev,
        {
          id: String(Date.now()),
          id_barang: product.id,
          kode_barang: product.kode_barang,
          satuan: product.satuan,
          deskripsi_item: product.nama_barang,
          kuantitas: 1,
          harga_satuan: 0,
          subtotal: 0,
        },
      ];
    });
  };

  // Validasi form item untuk Jasa maupun Dagang/Manufaktur
  const validateItemsForSubmit = (): { valid: true; validItems: LineItem[] } | { valid: false; message: string } => {
    if (grandTotal <= 0) {
      return { valid: false, message: 'Total transaksi harus lebih besar dari Rp 0.' };
    }

    if (inventoryEnabled) {
      const unlinkedFilledRow = items.find(
        (it) => !it.id_barang && (Number(it.harga_satuan) > 0 || it.deskripsi_item.trim() !== '')
      );
      if (unlinkedFilledRow) {
        return {
          valid: false,
          message:
            'Ada baris item yang belum memilih produk dari master Barang. Pilih produk agar HPP dan pengurangan stok tercatat otomatis.',
        };
      }

      const selectedItems = items.filter((it) => Boolean(it.id_barang));
      if (selectedItems.length === 0) {
        return {
          valid: false,
          message: 'Harap pilih minimal 1 produk dari master Barang untuk pesanan penjualan.',
        };
      }

      const zeroPriceItem = selectedItems.find((it) => (Number(it.harga_satuan) || 0) <= 0);
      if (zeroPriceItem) {
        return {
          valid: false,
          message: `Harap isi harga jual lebih besar dari Rp 0 untuk produk "${zeroPriceItem.deskripsi_item}".`,
        };
      }

      return { valid: true, validItems: selectedItems };
    }

    const validItems = items.filter((it) => it.deskripsi_item.trim() !== '');
    if (validItems.length === 0) {
      return { valid: false, message: 'Harap isi minimal 1 item deskripsi pesanan penjualan.' };
    }

    return { valid: true, validItems };
  };

  // Step 1: Validate the form, then ask for confirmation before saving
  const handleSubmitTransaction = () => {
    if (submitting) return;

    const check = validateItemsForSubmit();
    if (!check.valid) {
      setSaveResult({
        type: 'error',
        title: 'Pesanan Belum Bisa Disimpan',
        message: check.message,
      });
      return;
    }

    setConfirmOpen(true);
  };

  // Step 2: Save the order after the cashier confirms the summary
  const confirmSaveTransaction = async () => {
    if (submitting) return;

    const check = validateItemsForSubmit();
    if (!check.valid) {
      setConfirmOpen(false);
      setSaveResult({
        type: 'error',
        title: 'Pesanan Belum Bisa Disimpan',
        message: check.message,
      });
      return;
    }

    const validItems = check.validItems;

    setSubmitting(true);

    try {
      const mainDescription =
        validItems.length === 1
          ? validItems[0].deskripsi_item
          : `${validItems[0].deskripsi_item} (+${validItems.length - 1} item lainnya)`;

      const customerName = pelanggan.trim() || 'Pelanggan Umum';

      const payload = {
        tipe: 'Penjualan', // Strictly sales/income entry
        deskripsi: mainDescription,
        pelanggan: customerName,
        metode_bayar: metodeBayar,
        total_bayar: grandTotal,
        total: grandTotal,
        catatan: catatan.trim() || undefined,
        items: validItems.map((it) => {
          const q = Number(it.kuantitas) || 1;
          const p = Number(it.harga_satuan) || 0;
          return {
            ...(it.id_barang ? { id_barang: it.id_barang } : {}),
            ...(it.kode_barang ? { kode_barang: it.kode_barang } : {}),
            ...(it.satuan ? { satuan: it.satuan } : {}),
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

      const recordedHpp = typeof data.hpp_tercatat === 'number' ? data.hpp_tercatat : estimatedHpp;

      setLastSuccessTx({
        nomor_transaksi: data.transaksi.nomor_transaksi,
        nomor_jurnal: data.jurnal?.nomor_jurnal,
        total: grandTotal,
        hpp_tercatat: inventoryEnabled ? recordedHpp : 0,
        tanggal: new Date().toLocaleDateString('id-ID'),
        items: validItems,
        pelanggan: customerName,
        metode_bayar: metodeBayar,
      });

      // Reset Form for next order
      setItems([{ id: String(Date.now()), deskripsi_item: '', kuantitas: 1, harga_satuan: 0, subtotal: 0 }]);
      setCatatan('');
      setPelanggan('');
      setConfirmOpen(false);

      const resultDetails: FeedbackModalDetail[] = [
        { label: 'Nomor Transaksi', value: data.transaksi.nomor_transaksi },
        { label: 'Nomor Jurnal', value: data.jurnal?.nomor_jurnal || 'Tersimpan' },
        { label: 'Pelanggan', value: customerName },
        { label: 'Metode Bayar', value: metodeBayar },
        { label: 'Total Tagihan', value: `Rp ${grandTotal.toLocaleString('id-ID')}` },
      ];

      if (inventoryEnabled) {
        resultDetails.push({
          label: 'HPP Otomatis',
          value: `Rp ${recordedHpp.toLocaleString('id-ID')}`,
        });
      }

      setSaveResult({
        type: 'success',
        title: 'Pesanan Kasir Berhasil Disimpan',
        message: inventoryEnabled
          ? 'Transaksi penjualan berhasil dicatat. Jurnal Penjualan, HPP, pengurangan Persediaan, dan pembaruan stok barang telah otomatis diposting.'
          : 'Transaksi penjualan berhasil dicatat dan jurnal otomatis SAK EMKM telah terbentuk.',
        details: resultDetails,
      });

      loadTodayTransactions();
      if (inventoryEnabled) {
        loadBarang();
      }
    } catch (err: unknown) {
      setConfirmOpen(false);
      setSaveResult({
        type: 'error',
        title: 'Pesanan Kasir Gagal Disimpan',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan sistem.',
      });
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

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Kasir Penjualan (POS)' }]}
    >
      <div className="space-y-6">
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
              <p className="text-xs font-bold text-slate-800">
                {user.nama_lengkap} ({getRoleDisplayLabel(user.role)})
              </p>
            </div>
          </div>
        </div>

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
                  {typeof lastSuccessTx.hpp_tercatat === 'number' && lastSuccessTx.hpp_tercatat > 0 && (
                    <>
                      {' '}| HPP Tercatat: <strong className="text-white">Rp {lastSuccessTx.hpp_tercatat.toLocaleString('id-ID')}</strong>
                    </>
                  )}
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

            {/* Quick Presets / Master Product Picker Recommendation */}
            <div>
              {inventoryEnabled ? (
                <>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <Package className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Produk Cepat dari Master Barang ({organisasi.jenis_usaha}):</span>
                    </div>
                    <button
                      type="button"
                      onClick={loadBarang}
                      disabled={barangLoading}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 disabled:opacity-50"
                      title="Muat ulang daftar & stok barang"
                    >
                      <RefreshCw className={`w-3 h-3 ${barangLoading ? 'animate-spin' : ''}`} />
                      <span>Segarkan Stok</span>
                    </button>
                  </div>

                  {barangLoading && barangList.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                      <span>Memuat daftar produk master Barang...</span>
                    </div>
                  ) : barangList.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Belum ada produk aktif di master Barang. Tambahkan produk terlebih dahulu agar HPP dan stok tercatat otomatis.
                      </span>
                      {(user.role === 'Owner' || user.role === 'Manager') && (
                        <Link
                          href="/dashboard/transaksi"
                          className="font-bold underline text-amber-900 hover:text-amber-700"
                        >
                          Kelola Master Barang
                        </Link>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {barangList.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => handleApplyProductPreset(product)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-[11px] font-medium text-slate-700 border border-slate-200/80 transition"
                        >
                          <span>+ {product.nama_barang}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                              product.stok > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Stok {product.stok} {product.satuan}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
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
                </>
              )}
            </div>

            {/* 3. Line Items Table (Fixes Qty & Subtotal dynamic recalculation) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Rincian Item Penjualan
                  </label>
                  {inventoryEnabled && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pilih produk dari master Barang agar HPP (5-1001) dan pengurangan stok Persediaan tercatat otomatis.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition flex-shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tambah Item</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">
                        {inventoryEnabled ? 'Produk (Master Barang)' : 'Item / Layanan'}
                      </th>
                      <th className="py-2.5 px-2 w-28 text-center">Jumlah (Qty)</th>
                      <th className="py-2.5 px-3 w-36 text-right">
                        {inventoryEnabled ? 'Harga Jual (Rp)' : 'Harga Satuan (Rp)'}
                      </th>
                      <th className="py-2.5 px-3 w-36 text-right">Subtotal (Rp)</th>
                      <th className="py-2.5 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => {
                      const selectedProduct = item.id_barang ? barangById.get(item.id_barang) : undefined;
                      const totalQtyInCart = selectedProduct
                        ? cartQtyByBarangId.get(selectedProduct.id) || 0
                        : 0;
                      const isOverStock = Boolean(selectedProduct && totalQtyInCart > selectedProduct.stok);
                      const isBelowHpp = Boolean(
                        selectedProduct &&
                          selectedProduct.harga_beli > 0 &&
                          item.harga_satuan > 0 &&
                          item.harga_satuan < selectedProduct.harga_beli
                      );

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 align-top">
                          <td className="py-2.5 px-3">
                            {inventoryEnabled ? (
                              <div className="space-y-1.5">
                                <select
                                  value={item.id_barang || ''}
                                  onChange={(e) => handleSelectProduct(item.id, e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                                >
                                  <option value="">-- Pilih Produk dari Master Barang --</option>
                                  {barangList.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      [{b.kode_barang}] {b.nama_barang} (Stok: {b.stok} {b.satuan})
                                    </option>
                                  ))}
                                </select>

                                {selectedProduct && (
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500">
                                    <span className="font-mono font-semibold text-slate-600">
                                      {selectedProduct.kode_barang}
                                    </span>
                                    <span>•</span>
                                    <span>
                                      HPP: <strong className="font-mono text-slate-700">Rp {selectedProduct.harga_beli.toLocaleString('id-ID')}</strong>/{selectedProduct.satuan}
                                    </span>
                                    <span>•</span>
                                    <span className={selectedProduct.stok > 0 ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                      Stok: {selectedProduct.stok} {selectedProduct.satuan}
                                    </span>
                                  </div>
                                )}

                                {isOverStock && selectedProduct && (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                    <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                                    <span>
                                      Qty ({totalQtyInCart}) melebihi stok tercatat ({selectedProduct.stok} {selectedProduct.satuan})
                                    </span>
                                  </div>
                                )}

                                {isBelowHpp && selectedProduct && (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[10px] font-semibold text-rose-700">
                                    <AlertTriangle className="w-3 h-3 flex-shrink-0" />
                                    <span>
                                      Harga jual di bawah HPP (Rp {selectedProduct.harga_beli.toLocaleString('id-ID')})
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <input
                                type="text"
                                required
                                placeholder={`Contoh: Item Penjualan #${idx + 1}`}
                                value={item.deskripsi_item}
                                onChange={(e) => handleItemDescriptionChange(item.id, e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                              />
                            )}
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
                                value={item.kuantitas === 0 ? '' : item.kuantitas}
                                onChange={(e) => handleQtyChange(item.id, e.target.value)}
                                onBlur={() => {
                                  if (!item.kuantitas || Number(item.kuantitas) < 1) {
                                    handleQtyChange(item.id, 1);
                                  }
                                }}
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
                            <div>
                              Rp {((Number(item.kuantitas) || 1) * (Number(item.harga_satuan) || 0)).toLocaleString('id-ID')},00
                            </div>
                            {selectedProduct && selectedProduct.harga_beli > 0 && (
                              <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                                HPP: Rp {((Number(item.kuantitas) || 1) * selectedProduct.harga_beli).toLocaleString('id-ID')}
                              </div>
                            )}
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
                      );
                    })}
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
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-emerald-900">
                  ⚡ Mesin Jurnal Otomatis SAK EMKM
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Penjualan — Debit: Kas/Bank Utama | Kredit: Pendapatan Usaha Penjualan
                </p>
                {inventoryEnabled && (
                  <p className="text-[11px] text-emerald-800 mt-0.5 font-medium">
                    HPP &amp; Stok — Debit: HPP (5-1001) | Kredit: Persediaan (Est. HPP Rp {estimatedHpp.toLocaleString('id-ID')})
                  </p>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-extrabold uppercase self-start sm:self-center flex-shrink-0">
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
            <div className="bg-emerald-600 text-white rounded-3xl p-6 shadow-md border border-emerald-700 space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-500/60 pb-3">
                <span className="text-xs font-semibold text-emerald-100 uppercase tracking-wide">
                  Total Tagihan Kasir
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-white border border-white/25">
                  {metodeBayar}
                </span>
              </div>

              <div>
                <p className="text-3xl font-extrabold font-mono tracking-tight text-white">
                  Rp {grandTotal.toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-emerald-100 mt-1">
                  {inventoryEnabled
                    ? `${validItemCount} produk terhubung master Barang`
                    : `${items.length} item pesanan aktif`}
                </p>
              </div>

              {inventoryEnabled && (
                <div className="pt-3 border-t border-emerald-500/60 space-y-1.5 text-xs text-emerald-100">
                  <div className="flex items-center justify-between">
                    <span>Estimasi HPP Otomatis:</span>
                    <span className="font-mono font-bold text-white">
                      Rp {estimatedHpp.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Estimasi Laba Kotor:</span>
                    <span className="font-mono font-bold text-emerald-100">
                      Rp {estimatedGrossProfit.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-emerald-500/60 text-xs text-emerald-100 flex items-center justify-between">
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
      </div>

      {/* Modal: Konfirmasi Simpan Pesanan Kasir */}
      <ConfirmModal
        open={confirmOpen}
        title="Konfirmasi Simpan Pesanan"
        message={
          inventoryEnabled
            ? 'Periksa kembali ringkasan pesanan berikut. Setelah disimpan, jurnal Penjualan, HPP, pengurangan Persediaan, dan pembaruan stok master Barang akan langsung tercatat otomatis.'
            : 'Periksa kembali ringkasan pesanan berikut. Setelah disimpan, transaksi penjualan akan langsung tercatat dan jurnal otomatis SAK EMKM terbentuk.'
        }
        details={[
          { label: 'Pelanggan', value: pelanggan.trim() || 'Pelanggan Umum' },
          { label: 'Metode Bayar', value: metodeBayar },
          {
            label: inventoryEnabled ? 'Jumlah Produk' : 'Jumlah Item',
            value: `${validItemCount} ${inventoryEnabled ? 'produk' : 'item'}`,
          },
          { label: 'Total Tagihan', value: `Rp ${grandTotal.toLocaleString('id-ID')}` },
          ...(inventoryEnabled
            ? [
                { label: 'Estimasi HPP', value: `Rp ${estimatedHpp.toLocaleString('id-ID')}` },
                { label: 'Estimasi Laba Kotor', value: `Rp ${estimatedGrossProfit.toLocaleString('id-ID')}` },
              ]
            : []),
        ]}
        confirmLabel="Ya, Simpan Pesanan"
        cancelLabel="Periksa Lagi"
        loading={submitting}
        onConfirm={confirmSaveTransaction}
        onCancel={() => {
          if (!submitting) setConfirmOpen(false);
        }}
      />

      {/* Modal: Hasil Simpan Pesanan Kasir */}
      <FeedbackModal
        open={saveResult !== null}
        type={saveResult?.type ?? 'success'}
        title={saveResult?.title ?? ''}
        message={saveResult?.message ?? ''}
        details={saveResult?.details}
        onClose={() => setSaveResult(null)}
      />
    </DashboardShell>
  );
}
