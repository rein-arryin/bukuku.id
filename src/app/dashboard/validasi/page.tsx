'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Search,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  AlertCircle,
  Loader2,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import TransactionRoadmap from '@/components/TransactionRoadmap';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';
import DocumentPreviewModal, { PreviewDocTarget } from '@/components/DocumentPreviewModal';
import FeedbackModal, { FeedbackModalDetail } from '@/components/FeedbackModal';
import { JournalPreviewLine, SystemCheckItem } from '@/lib/types';

interface PurchaseRow {
  id: string;
  nomor_transaksi: string;
  nomor_faktur?: string | null;
  tanggal: string;
  tanggal_pengajuan?: string | null;
  pelanggan?: string | null;
  deskripsi: string;
  metode_bayar: string;
  status_pembayaran: string;
  jenis_pembelian: string;
  subtotal_sebelum_diskon: number;
  total_diskon: number;
  total_pajak: number;
  biaya_tambahan: number;
  total: number;
  status_transaksi: string;
  catatan_validasi?: string | null;
  pengguna?: { id: string; nama_lengkap: string; username: string };
  validator?: { id: string; nama_lengkap: string; username: string } | null;
  kontak?: { id: string; nama: string; is_active: boolean } | null;
  details: Array<{
    id: string;
    kode_barang?: string | null;
    deskripsi_item: string;
    satuan?: string;
    kuantitas: number;
    harga_satuan: number;
    diskon: number;
    pajak: number;
    subtotal: number;
  }>;
  dokumen: Array<{
    id: string;
    jenis_dokumen: string;
    nama_file: string;
    mime_type: string;
    ukuran_file: number;
  }>;
  jurnal?: { id: string; nomor_jurnal: string; status: string } | null;
}

interface SystemCheckResponse {
  overallStatus: 'VALID' | 'INVALID';
  allValid: boolean;
  checks: SystemCheckItem[];
  journalPreview: {
    aturan_jurnal: string;
    lines: JournalPreviewLine[];
    total_debit: number;
    total_kredit: number;
    is_balanced: boolean;
  } | null;
}

export default function ValidasiTransaksiPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner', 'Manager']);

  const [transactions, setTransactions] = useState<PurchaseRow[]>([]);
  const [listLoading, setListLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Menunggu Validasi');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [creatorFilter, setCreatorFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Selected transaction inspection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PurchaseRow | null>(null);
  const [systemCheck, setSystemCheck] = useState<SystemCheckResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Validation Decision
  const [catatanValidasi, setCatatanValidasi] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionResult, setDecisionResult] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    message: string;
    details?: FeedbackModalDetail[];
  } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocTarget | null>(null);

  const loadList = async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (supplierFilter !== 'all') params.set('pemasok', supplierFilter);
      if (creatorFilter !== 'all') params.set('pembuat', creatorFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await fetch(`/api/pembelian?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data.transactions) {
        setTransactions(data.transactions);
        if (data.transactions.length > 0 && !selectedId) {
          inspectTransaction(data.transactions[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setListLoading(false);
    }
  };

  const inspectTransaction = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/validasi/${id}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedDetail(data.transaksi);
        setSystemCheck(data.systemCheck);
        setCatatanValidasi(data.transaksi?.catatan_validasi || '');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (user && !accessDenied) {
      loadList();
    }
  }, [user, accessDenied, statusFilter, supplierFilter, creatorFilter]);

  const supplierOptions = useMemo(() => {
    const map = new Map<string, string>();
    transactions.forEach((t) => {
      if (t.kontak?.id) map.set(t.kontak.id, t.kontak.nama);
    });
    return Array.from(map.entries());
  }, [transactions]);

  const creatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    transactions.forEach((t) => {
      if (t.pengguna?.id) map.set(t.pengguna.id, t.pengguna.nama_lengkap);
    });
    return Array.from(map.entries());
  }, [transactions]);

  const handleDecision = async (tindakan: 'return' | 'reject' | 'approve') => {
    if (!selectedDetail || submittingDecision) return;

    const nomorTransaksi = selectedDetail.nomor_transaksi;

    if ((tindakan === 'return' || tindakan === 'reject') && !catatanValidasi.trim()) {
      setDecisionResult({
        type: 'error',
        title:
          tindakan === 'return'
            ? 'Catatan Perbaikan Belum Diisi'
            : 'Alasan Penolakan Belum Diisi',
        message:
          tindakan === 'return'
            ? 'Catatan perbaikan wajib diisi sebelum mengembalikan transaksi ke kasir.'
            : 'Alasan penolakan wajib diisi sebelum menolak transaksi.',
      });
      return;
    }

    if (tindakan === 'approve' && !systemCheck?.allValid) {
      setDecisionResult({
        type: 'error',
        title: 'Transaksi Belum Dapat Disetujui',
        message:
          'Transaksi tidak dapat disetujui karena masih ada pemeriksaan sistem yang berstatus INVALID.',
      });
      return;
    }

    setSubmittingDecision(true);
    try {
      const res = await fetch(`/api/validasi/${selectedDetail.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tindakan, catatan: catatanValidasi.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses keputusan validasi.');
      }

      const resultMap = {
        approve: {
          type: 'success' as const,
          title: 'Transaksi Berhasil Disetujui',
          status: 'Disetujui',
        },
        reject: {
          type: 'error' as const,
          title: 'Transaksi Ditolak',
          status: 'Ditolak',
        },
        return: {
          type: 'warning' as const,
          title: 'Transaksi Dikembalikan untuk Perbaikan',
          status: 'Dikembalikan untuk Perbaikan',
        },
      }[tindakan];

      setDecisionResult({
        type: resultMap.type,
        title: resultMap.title,
        message: data.message,
        details: [
          { label: 'Nomor Transaksi', value: nomorTransaksi },
          { label: 'Status', value: resultMap.status },
        ],
      });

      await inspectTransaction(selectedDetail.id);
      await loadList();
    } catch (err: unknown) {
      setDecisionResult({
        type: 'error',
        title: 'Keputusan Validasi Gagal Diproses',
        message: err instanceof Error ? err.message : 'Gagal memproses validasi.',
      });
    } finally {
      setSubmittingDecision(false);
    }
  };

  if (loading) return <LoadingScreen title="Memuat Halaman Validasi Transaksi..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  const canValidateSelected = selectedDetail?.status_transaksi === 'Menunggu Validasi';

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Validasi Transaksi' }]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ClipboardCheck className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Validasi Transaksi Pembelian
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Periksa kelengkapan dokumen, validasi otomatis 8 kriteria sistem, dan putuskan persetujuan transaksi.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              Antrean: {transactions.filter((t) => t.status_transaksi === 'Menunggu Validasi').length} menunggu
            </span>
          </div>
        </div>

        {/* A. ROADMAP ALUR TRANSAKSI (Manager & Owner Only) */}
        <TransactionRoadmap
          statusTransaksi={selectedDetail?.status_transaksi || 'Menunggu Validasi'}
          hasJournal={Boolean(selectedDetail?.jurnal)}
          journalStatus={selectedDetail?.jurnal?.status}
        />

        {/* B. DAFTAR TRANSAKSI MENUNGGU VALIDASI */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Daftar Transaksi Pembelian
                </h2>
                <p className="text-xs text-slate-500">
                  Pilih transaksi untuk membuka pemeriksaan detail dan checklist otomatis backend
                </p>
              </div>
              <button
                type="button"
                onClick={loadList}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition self-start"
              >
                Terapkan Filter
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-9 items-end gap-2.5 text-xs">
              <div className="relative min-w-0 sm:col-span-2 xl:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no. transaksi, faktur, pemasok..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadList()}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium xl:col-span-2"
              >
                <option value="Menunggu Validasi">Menunggu Validasi</option>
                <option value="all">Semua Status</option>
                <option value="Dikembalikan untuk Perbaikan">Dikembalikan untuk Perbaikan</option>
                <option value="Disetujui">Disetujui</option>
                <option value="Ditolak">Ditolak</option>
                <option value="Diposting">Diposting</option>
              </select>

              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium xl:col-span-2"
              >
                <option value="all">Semua Pemasok</option>
                {supplierOptions.map(([id, nama]) => (
                  <option key={id} value={id}>
                    {nama}
                  </option>
                ))}
              </select>

              <select
                value={creatorFilter}
                onChange={(e) => setCreatorFilter(e.target.value)}
                className="min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium"
              >
                <option value="all">Semua Kasir</option>
                {creatorOptions.map(([id, nama]) => (
                  <option key={id} value={id}>
                    {nama}
                  </option>
                ))}
              </select>

              <div className="flex min-w-0 items-end gap-2 sm:col-span-1 lg:col-span-2 xl:col-span-2">
                <label className="min-w-0 flex-1">
                  <span className="mb-1 block whitespace-nowrap text-[10px] font-semibold text-slate-500">
                    Tanggal mulai
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    title="Tanggal mulai"
                    aria-label="Tanggal mulai"
                    className="w-full min-w-0 px-2 py-2 rounded-xl border border-slate-300 text-[11px]"
                  />
                </label>
                <label className="min-w-0 flex-1">
                  <span className="mb-1 block whitespace-nowrap text-[10px] font-semibold text-slate-500">
                    Tanggal akhir
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    title="Tanggal akhir"
                    aria-label="Tanggal akhir"
                    className="w-full min-w-0 px-2 py-2 rounded-xl border border-slate-300 text-[11px]"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Nomor Transaksi</th>
                  <th className="py-3 px-4">Nomor Faktur</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Pemasok</th>
                  <th className="py-3 px-4">Kasir Pembuat</th>
                  <th className="py-3 px-4 text-center">Jml Barang</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Tgl Pengajuan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listLoading ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                      Memuat daftar transaksi...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">
                      Tidak ada transaksi pada filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => {
                    const isSelected = selectedId === t.id;
                    return (
                      <tr
                        key={t.id}
                        className={`transition cursor-pointer ${
                          isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50/70'
                        }`}
                        onClick={() => inspectTransaction(t.id)}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {t.nomor_transaksi}
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">{t.nomor_faktur || '-'}</td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {new Date(t.tanggal).toLocaleDateString('id-ID')}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          {t.kontak?.nama || t.pelanggan || '-'}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{t.pengguna?.nama_lengkap || '-'}</td>
                        <td className="py-3 px-4 text-center font-bold">{t.details.length}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          Rp {t.total.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {t.tanggal_pengajuan
                            ? new Date(t.tanggal_pengajuan).toLocaleDateString('id-ID')
                            : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={t.status_transaksi} size="xs" />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              inspectTransaction(t.id);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                              isSelected
                                ? 'bg-emerald-600 text-white'
                                : 'border border-slate-200 hover:bg-slate-100 text-slate-700'
                            }`}
                          >
                            Periksa Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* C, D, E: DETAIL PEMERIKSAAN, CHECKLIST 8 KRITERIA, KEPUTUSAN */}
        {detailLoading ? (
          <div className="bg-white rounded-3xl p-12 border border-slate-200/80 text-center text-xs text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            Menjalankan pemeriksaan sistem otomatis pada backend...
          </div>
        ) : (
          selectedDetail && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT 7 COLS: C. Detail Pemeriksaan Transaksi */}
              <div className="lg:col-span-7 space-y-6">
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Detail Pemeriksaan Transaksi
                      </h3>
                      <p className="text-[11px] text-slate-500">{selectedDetail.nomor_transaksi}</p>
                    </div>
                    <StatusBadge status={selectedDetail.status_transaksi} />
                  </div>

                  {/* Informasi Transaksi */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Transaksi</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedDetail.nomor_transaksi}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Faktur</span>
                      <span className="font-bold text-slate-900">{selectedDetail.nomor_faktur || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Tanggal Pembelian</span>
                      <span className="font-semibold text-slate-800">
                        {new Date(selectedDetail.tanggal).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nama Pemasok</span>
                      <span className="font-bold text-slate-900">
                        {selectedDetail.kontak?.nama || selectedDetail.pelanggan || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Pembuat Transaksi</span>
                      <span className="font-semibold text-slate-800">
                        {selectedDetail.pengguna?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Tanggal Pengajuan</span>
                      <span className="font-semibold text-slate-800">
                        {selectedDetail.tanggal_pengajuan
                          ? new Date(selectedDetail.tanggal_pengajuan).toLocaleString('id-ID')
                          : '-'}
                      </span>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <span className="text-[11px] text-slate-500 block">Keterangan</span>
                      <span className="text-slate-800">{selectedDetail.deskripsi}</span>
                    </div>
                  </div>

                  {/* Detail Barang */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Detail Barang
                    </h4>
                    <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                          <tr>
                            <th className="py-2.5 px-3">Barang</th>
                            <th className="py-2.5 px-3 text-center">Qty</th>
                            <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                            <th className="py-2.5 px-3 text-right">Diskon</th>
                            <th className="py-2.5 px-3 text-right">Pajak</th>
                            <th className="py-2.5 px-3 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedDetail.details.map((d) => (
                            <tr key={d.id}>
                              <td className="py-2.5 px-3 font-medium text-slate-800">
                                {d.kode_barang ? `[${d.kode_barang}] ` : ''}
                                {d.deskripsi_item}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {d.kuantitas} {d.satuan}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                Rp {d.harga_satuan.toLocaleString('id-ID')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-rose-600">
                                Rp {(d.diskon || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                Rp {(d.pajak || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold">
                                Rp {d.subtotal.toLocaleString('id-ID')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold">
                          <tr>
                            <td colSpan={5} className="py-2.5 px-3 text-right">
                              Total Transaksi (termasuk biaya tambahan Rp{' '}
                              {(selectedDetail.biaya_tambahan || 0).toLocaleString('id-ID')})
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                              Rp {selectedDetail.total.toLocaleString('id-ID')}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Dokumen Pendukung */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Dokumen Pendukung ({selectedDetail.dokumen.length})
                    </h4>
                    {selectedDetail.dokumen.length === 0 ? (
                      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                        Tidak ada dokumen pendukung terlampir.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedDetail.dokumen.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 truncate">{d.nama_file}</p>
                                <p className="text-[11px] text-slate-500">
                                  {d.jenis_dokumen} &bull; {(d.ukuran_file / 1024).toFixed(1)} KB
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  url: `/api/dokumen/${d.id}`,
                                  nama_file: d.nama_file,
                                  mime_type: d.mime_type,
                                  jenis_dokumen: d.jenis_dokumen,
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 font-semibold text-[11px]"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" /> Preview Dokumen
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Preview Jurnal Otomatis (BELUM DIPOSTING) */}
                  {systemCheck?.journalPreview && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                          Preview Jurnal Otomatis
                        </h4>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Preview Draft — Belum Diposting
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                        <strong>Aturan:</strong> {systemCheck.journalPreview.aturan_jurnal}
                      </p>
                      <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                            <tr>
                              <th className="py-2 px-3">Kode Akun</th>
                              <th className="py-2 px-3">Nama Akun</th>
                              <th className="py-2 px-3 text-right">Debit</th>
                              <th className="py-2 px-3 text-right">Kredit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {systemCheck.journalPreview.lines.map((line, idx) => (
                              <tr key={idx}>
                                <td className="py-2 px-3 font-mono text-slate-700">{line.kode_akun}</td>
                                <td className="py-2 px-3 font-medium text-slate-800">{line.nama_akun}</td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">
                                  {line.debit > 0 ? `Rp ${line.debit.toLocaleString('id-ID')}` : '-'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">
                                  {line.kredit > 0 ? `Rp ${line.kredit.toLocaleString('id-ID')}` : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-slate-50 border-t border-slate-200 font-extrabold">
                            <tr>
                              <td colSpan={2} className="py-2 px-3 text-right">
                                Total Debit / Kredit
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-emerald-700">
                                Rp {systemCheck.journalPreview.total_debit.toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-emerald-700">
                                Rp {systemCheck.journalPreview.total_kredit.toLocaleString('id-ID')}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* RIGHT 5 COLS: D. 8 Checks & E. Keputusan */}
              <div className="lg:col-span-5 space-y-6">
                {/* D. Pemeriksaan Sistem Otomatis */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4.5 h-4.5 text-emerald-600" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Pemeriksaan Sistem Otomatis
                      </h3>
                    </div>
                    {systemCheck && (
                      <StatusBadge
                        status={systemCheck.overallStatus}
                      />
                    )}
                  </div>

                  {systemCheck && (
                    <div className="space-y-2.5">
                      {systemCheck.checks.map((c, idx) => (
                        <div
                          key={c.key}
                          className={`p-3 rounded-2xl border text-xs flex items-start gap-2.5 ${
                            c.status === 'Valid'
                              ? 'bg-emerald-50/60 border-emerald-200'
                              : 'bg-rose-50 border-rose-200'
                          }`}
                        >
                          {c.status === 'Valid' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {idx + 1}. {c.label}
                              </span>
                              <StatusBadge status={c.status} size="xs" />
                            </div>
                            <p
                              className={`text-[11px] mt-0.5 ${
                                c.status === 'Valid' ? 'text-emerald-800' : 'text-rose-700 font-medium'
                              }`}
                            >
                              {c.reason}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* E. Catatan dan Keputusan Validasi */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Catatan & Keputusan Validasi
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Catatan wajib diisi jika mengembalikan atau menolak transaksi.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Catatan Validasi / Alasan Pemeriksaan
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canValidateSelected}
                      placeholder="Tuliskan alasan pemeriksaan, permintaan revisi faktur/dokumen, atau catatan persetujuan..."
                      value={catatanValidasi}
                      onChange={(e) => setCatatanValidasi(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:bg-slate-100"
                    />
                  </div>

                  {!canValidateSelected ? (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      Transaksi berstatus <strong>{selectedDetail.status_transaksi}</strong>. Keputusan validasi hanya tersedia saat berstatus <strong>Menunggu Validasi</strong>.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={submittingDecision || !systemCheck?.allValid}
                        onClick={() => handleDecision('approve')}
                        className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {submittingDecision ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>Setujui dan Lanjutkan</span>
                      </button>

                      {!systemCheck?.allValid && (
                        <p className="text-[11px] text-rose-600 font-semibold text-center">
                          Tombol Setujui dinonaktifkan karena terdapat pemeriksaan sistem berstatus INVALID.
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => handleDecision('return')}
                          className="py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs transition flex items-center justify-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Kembalikan untuk Perbaikan</span>
                        </button>

                        <button
                          type="button"
                          disabled={submittingDecision}
                          onClick={() => handleDecision('reject')}
                          className="py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition flex items-center justify-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Tolak Transaksi</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )
        )}
      </div>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />

      {/* Modal: Hasil Keputusan Validasi */}
      <FeedbackModal
        open={decisionResult !== null}
        type={decisionResult?.type ?? 'success'}
        title={decisionResult?.title ?? ''}
        message={decisionResult?.message ?? ''}
        details={decisionResult?.details}
        onClose={() => setDecisionResult(null)}
      />
    </DashboardShell>
  );
}
