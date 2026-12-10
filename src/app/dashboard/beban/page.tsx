'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CreditCard,
  Loader2,
  QrCode,
  ReceiptText,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { JenisUsaha, UserRole } from '@/lib/types';
import DashboardShell from '@/components/DashboardShell';
import ConfirmModal from '@/components/ConfirmModal';
import FeedbackModal, { FeedbackModalDetail } from '@/components/FeedbackModal';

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

interface CoaOption {
  id: string;
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: string;
  saldo?: number;
}

interface RecentExpense {
  id: string;
  nomor_transaksi: string;
  tanggal: string;
  deskripsi: string;
  metode_bayar: string;
  total_bayar: number;
  total: number;
  jurnal?: {
    nomor_jurnal?: string;
    details?: Array<{
      coa?: {
        kode_akun: string;
        nama_akun: string;
        kelompok_akun: string;
      } | null;
    }>;
  };
}

const PAYMENT_METHODS = [
  { id: 'Tunai', icon: Banknote },
  { id: 'Transfer Bank', icon: CreditCard },
  { id: 'QRIS', icon: QrCode },
] as const;

function getExpenseAccountLabel(tx: RecentExpense): string {
  const detail = tx.jurnal?.details?.find((d) => d.coa?.kelompok_akun === 'Beban');
  if (!detail?.coa) return '—';
  return `${detail.coa.kode_akun} · ${detail.coa.nama_akun}`;
}

export default function BebanPage() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [organisasi, setOrganisasi] = useState<OrgData | null>(null);

  const [accounts, setAccounts] = useState<CoaOption[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountId, setAccountId] = useState('');

  const [deskripsi, setDeskripsi] = useState('');
  const [nominal, setNominal] = useState('');
  const [metodeBayar, setMetodeBayar] = useState<string>('Tunai');
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveResult, setSaveResult] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    details?: FeedbackModalDetail[];
  } | null>(null);

  const [recent, setRecent] = useState<RecentExpense[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);

  const loadExpenseAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const res = await fetch('/api/coa?kelompok=Beban', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.accounts)) {
        const list = data.accounts as CoaOption[];
        setAccounts(list);
        setAccountId((prev) => {
          if (prev && list.some((acc) => acc.id === prev)) return prev;
          return (
            list.find((acc) => acc.kode_akun === '6-1006')?.id ||
            list[0]?.id ||
            ''
          );
        });
      }
    } catch (err) {
      console.error('Gagal memuat akun beban:', err);
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadRecentExpenses = useCallback(async () => {
    setRecentLoading(true);
    try {
      const now = new Date();
      const res = await fetch(
        `/api/transaksi?tipe=Beban&month=${now.getMonth() + 1}&year=${now.getFullYear()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.transactions)) {
        setRecent(data.transactions as RecentExpense[]);
      }
    } catch (err) {
      console.error('Gagal memuat riwayat beban:', err);
    } finally {
      setRecentLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me', {
          headers: { 'Cache-Control': 'no-cache' },
        });
        const data = await res.json();
        if (!isMounted) return;

        if (res.ok && data.authenticated) {
          setUser(data.user);
          setOrganisasi(data.organisasi);
          void loadExpenseAccounts();
          void loadRecentExpenses();
        } else {
          setAuthError(data.error || 'Sesi otentikasi tidak valid.');
        }
      } catch {
        if (!isMounted) return;
        setAuthError('Gagal memverifikasi sesi login dengan server.');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void checkAuth();

    return () => {
      isMounted = false;
    };
  }, [loadExpenseAccounts, loadRecentExpenses]);

  const nominalValue = useMemo(() => Number(nominal || 0), [nominal]);
  const selectedAccount = useMemo(
    () => accounts.find((acc) => acc.id === accountId) || null,
    [accounts, accountId]
  );
  const monthlyTotal = useMemo(
    () =>
      recent.reduce(
        (sum, tx) => sum + (Number(tx.total_bayar) || Number(tx.total) || 0),
        0
      ),
    [recent]
  );
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    []
  );

  const handleNominalChange = (value: string) => {
    setNominal(value.replace(/[^0-9]/g, ''));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!selectedAccount) {
      setSaveResult({
        type: 'error',
        title: 'Beban Belum Bisa Dicatat',
        message: 'Akun beban belum tersedia atau belum dipilih.',
      });
      return;
    }
    if (!deskripsi.trim()) {
      setSaveResult({
        type: 'error',
        title: 'Beban Belum Bisa Dicatat',
        message: 'Keterangan beban wajib diisi.',
      });
      return;
    }
    if (!Number.isFinite(nominalValue) || nominalValue <= 0) {
      setSaveResult({
        type: 'error',
        title: 'Beban Belum Bisa Dicatat',
        message: 'Nominal beban harus lebih besar dari Rp 0.',
      });
      return;
    }

    setConfirmOpen(true);
  };

  const confirmSave = async () => {
    if (submitting) return;

    const account = selectedAccount;
    if (!account || !deskripsi.trim() || nominalValue <= 0) {
      setConfirmOpen(false);
      setSaveResult({
        type: 'error',
        title: 'Beban Belum Bisa Dicatat',
        message: 'Data beban belum lengkap. Periksa akun, keterangan, dan nominal.',
      });
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch('/api/transaksi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipe: 'Beban',
          deskripsi: deskripsi.trim(),
          total: nominalValue,
          metode_bayar: metodeBayar,
          id_coa_debit: account.id,
          catatan: catatan.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencatat beban.');
      }

      setConfirmOpen(false);
      setSaveResult({
        type: 'success',
        title: 'Beban Berhasil Dicatat',
        message:
          'Beban operasional berhasil dicatat dan jurnal otomatis SAK EMKM langsung diposting ke buku besar.',
        details: [
          { label: 'Nomor Transaksi', value: data.transaksi?.nomor_transaksi || '-' },
          { label: 'Nomor Jurnal', value: data.jurnal?.nomor_jurnal || 'Tersimpan' },
          { label: 'Akun Beban', value: `${account.kode_akun} · ${account.nama_akun}` },
          { label: 'Metode Bayar', value: metodeBayar },
          { label: 'Nominal', value: `Rp ${nominalValue.toLocaleString('id-ID')}` },
        ],
      });

      setDeskripsi('');
      setNominal('');
      setCatatan('');
      void loadRecentExpenses();
      void loadExpenseAccounts();
    } catch (err: unknown) {
      setConfirmOpen(false);
      setSaveResult({
        type: 'error',
        title: 'Beban Gagal Dicatat',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan sistem.',
      });
    } finally {
      setSubmitting(false);
    }
  };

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
            onClick={() => {
              window.location.href = '/login';
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition"
          >
            Masuk Kembali
          </button>
        </div>
      </div>
    );
  }

  if (loading || !user || !organisasi) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm max-w-sm w-full mx-4">
          <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-800">Menyiapkan Halaman Beban...</p>
          <p className="text-xs text-slate-500 mt-1">Memverifikasi hak akses pengguna</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Catat Beban Operasional' }]}
    >
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-3.5">
            <span className="p-3 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100">
              <Wallet className="w-7 h-7" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  Catat Beban Operasional
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Langsung Posting
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Pencatatan beban usaha dan kas keluar untuk <strong>{organisasi.nama_usaha}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200/80">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Dicatat Oleh</p>
              <p className="text-xs font-bold text-slate-800">{user.nama_lengkap}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form Beban */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-2 bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                Form Beban Baru
              </h2>
              <span className="text-[11px] font-semibold text-slate-500">
                Tanggal: {todayLabel}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Akun Beban
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                disabled={accountsLoading || accounts.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-60"
              >
                {accountsLoading && <option value="">Memuat akun beban...</option>}
                {!accountsLoading && accounts.length === 0 && (
                  <option value="">Belum ada akun beban di COA</option>
                )}
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.kode_akun} · {acc.nama_akun}
                  </option>
                ))}
              </select>
              {!accountsLoading && accounts.length === 0 && (
                <p className="text-[11px] text-rose-600 mt-1.5">
                  Tambahkan akun dengan kelompok Beban di menu Daftar Akun terlebih dahulu.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Keterangan Beban
              </label>
              <input
                type="text"
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Contoh: Pembayaran listrik & internet bulan Desember"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nominal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={nominal}
                  onChange={(e) => handleNominalChange(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-300"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Rp {nominalValue.toLocaleString('id-ID')}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map((method) => {
                    const isSelected = metodeBayar === method.id;
                    const Icon = method.icon;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setMetodeBayar(method.id)}
                        className={`py-2 px-2 rounded-xl border text-[10px] font-bold transition flex items-center justify-center gap-1 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{method.id}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Catatan (opsional)
              </label>
              <textarea
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                rows={2}
                placeholder="Nomor bukti, nama vendor, atau keterangan tambahan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none placeholder:text-slate-400 resize-none"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs flex items-start gap-2.5">
              <ReceiptText className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
              <p className="text-slate-600 leading-relaxed">
                Jurnal otomatis:{' '}
                <strong className="text-slate-800">
                  Debit {selectedAccount ? `${selectedAccount.kode_akun} ${selectedAccount.nama_akun}` : 'akun beban'}
                </strong>{' '}
                | Kredit {metodeBayar === 'Tunai' ? 'Kas Utama' : 'Bank Operasional'}. Jurnal berstatus{' '}
                <strong className="text-emerald-700">Posted</strong> dan langsung masuk laporan &amp; grafik.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || accountsLoading || accounts.length === 0}
              className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm shadow-lg shadow-rose-600/20 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyimpan Beban...
                </>
              ) : (
                <>
                  <Wallet className="w-4 h-4" />
                  Simpan Beban Operasional
                </>
              )}
            </button>
          </form>

          {/* Ringkasan Bulan Ini */}
          <div className="space-y-4">
            <div className="bg-gradient-to-br from-rose-600 to-rose-800 text-white rounded-3xl p-6 shadow-lg">
              <div className="flex items-center gap-2 text-rose-100">
                <TrendingDown className="w-4 h-4" />
                <span className="text-[11px] font-bold uppercase tracking-wide">
                  Total Beban Bulan Ini
                </span>
              </div>
              <p className="text-3xl font-extrabold tracking-tight mt-2">
                Rp {monthlyTotal.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-rose-100 mt-1">
                {recent.length} transaksi beban tercatat bulan ini
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 text-xs space-y-2">
              <p className="font-bold text-slate-800">Tips pencatatan</p>
              <ul className="text-slate-600 space-y-1.5 leading-relaxed list-disc pl-4">
                <li>Gunakan akun beban yang sesuai agar laporan mudah dibaca.</li>
                <li>Beban langsung memengaruhi laba bersih pada periode berjalan.</li>
                <li>Pastikan nominal sesuai bukti pembayaran/kuitansi.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Riwayat Beban */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
              Riwayat Beban Bulan Ini
            </h2>
            {recentLoading && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Memuat...
              </span>
            )}
          </div>

          {!recentLoading && recent.length === 0 ? (
            <div className="py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <ReceiptText className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-slate-700">Belum ada beban tercatat</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Beban yang kamu simpan akan muncul di sini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 rounded-l-xl">Tanggal</th>
                    <th className="py-2.5 px-3">Keterangan</th>
                    <th className="py-2.5 px-3">Akun Beban</th>
                    <th className="py-2.5 px-3">Metode</th>
                    <th className="py-2.5 px-3 text-right rounded-r-xl">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {new Date(tx.tanggal).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">{tx.deskripsi}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {tx.nomor_transaksi}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{getExpenseAccountLabel(tx)}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-[10px] font-bold text-slate-600">
                          {tx.metode_bayar}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-700 whitespace-nowrap">
                        Rp {(Number(tx.total_bayar) || Number(tx.total) || 0).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Konfirmasi Beban */}
      <ConfirmModal
        open={confirmOpen}
        title="Konfirmasi Catat Beban"
        message="Periksa kembali data beban berikut. Setelah disimpan, jurnal otomatis SAK EMKM akan langsung diposting."
        details={[
          { label: 'Akun Beban', value: selectedAccount ? `${selectedAccount.kode_akun} · ${selectedAccount.nama_akun}` : '-' },
          { label: 'Keterangan', value: deskripsi.trim() || '-' },
          { label: 'Metode Bayar', value: metodeBayar },
          { label: 'Nominal', value: `Rp ${nominalValue.toLocaleString('id-ID')}` },
          { label: 'Tanggal', value: todayLabel },
        ]}
        confirmLabel="Ya, Simpan Beban"
        cancelLabel="Periksa Lagi"
        loading={submitting}
        onConfirm={confirmSave}
        onCancel={() => {
          if (!submitting) setConfirmOpen(false);
        }}
      />

      {/* Modal: Hasil */}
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
