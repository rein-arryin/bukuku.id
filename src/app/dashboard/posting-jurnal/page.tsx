'use client';

import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  CheckCircle2,
  XCircle,
  Eye,
  FileText,
  Save,
  Send,
  AlertCircle,
  Loader2,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import TransactionRoadmap from '@/components/TransactionRoadmap';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';
import DocumentPreviewModal, { PreviewDocTarget } from '@/components/DocumentPreviewModal';
import { SystemCheckItem } from '@/lib/types';

interface PostingJurnalItem {
  id: string;
  nomor_jurnal: string;
  tanggal: string;
  keterangan: string;
  status: string;
  aturan_jurnal?: string | null;
  catatan?: string | null;
  posted_by?: string | null;
  posted_at?: string | null;
  total_debit: number;
  total_kredit: number;
  periode?: { id: string; nama_periode: string; status: string } | null;
  details: Array<{
    id: string;
    debit: number;
    kredit: number;
    keterangan?: string | null;
    coa: { kode_akun: string; nama_akun: string; kelompok_akun: string };
  }>;
  transaksi?: {
    id: string;
    nomor_transaksi: string;
    nomor_faktur?: string | null;
    tanggal: string;
    pelanggan?: string | null;
    total: number;
    status_transaksi: string;
    pengguna?: { nama_lengkap: string };
    validator?: { nama_lengkap: string } | null;
    kontak?: { nama: string } | null;
    dokumen: Array<{
      id: string;
      jenis_dokumen: string;
      nama_file: string;
      mime_type: string;
      ukuran_file: number;
    }>;
  } | null;
}

export default function PostingJurnalPembelianPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner', 'Manager']);

  const [journals, setJournals] = useState<PostingJurnalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preCheck, setPreCheck] = useState<{
    overallStatus: 'VALID' | 'INVALID';
    allValid: boolean;
    checks: SystemCheckItem[];
  } | null>(null);
  const [listLoading, setListLoading] = useState(true);

  const [catatan, setCatatan] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [postingSubmitting, setPostingSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocTarget | null>(null);

  const loadData = async (targetId?: string) => {
    setListLoading(true);
    try {
      const qs = targetId ? `?id=${targetId}` : '';
      const res = await fetch(`/api/posting-jurnal${qs}`);
      const data = await res.json();
      if (res.ok) {
        setJournals(data.journals || []);
        setSelectedId(data.selectedId || null);
        setPreCheck(data.preCheck || null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    if (user && !accessDenied) {
      const urlId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('id') || undefined
          : undefined;
      loadData(urlId);
    }
  }, [user, accessDenied]);

  const selected = journals.find((j) => j.id === selectedId) || null;

  useEffect(() => {
    if (selected) {
      setCatatan(selected.catatan || '');
    }
  }, [selected?.id]);

  const handleSaveAsDraft = async () => {
    if (!selected || selected.status === 'Posted') return;
    setSavingDraft(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/jurnal-pembelian', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selected.id, catatan, action: 'update_note' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan draft jurnal.');
      setFeedback({ type: 'success', text: data.message });
      await loadData(selected.id);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan draft.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmPosting = async () => {
    if (!selected || postingSubmitting) return;
    setPostingSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/posting-jurnal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_jurnal: selected.id, catatan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memposting jurnal.');

      setShowConfirmModal(false);
      setFeedback({ type: 'success', text: data.message });
      await loadData(selected.id);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memposting jurnal.',
      });
      setShowConfirmModal(false);
    } finally {
      setPostingSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen title="Memuat Posting Jurnal Pembelian..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  const totalDebit = selected ? selected.details.reduce((s, d) => s + d.debit, 0) : 0;
  const totalKredit = selected ? selected.details.reduce((s, d) => s + d.kredit, 0) : 0;
  const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalKredit) < 0.01;
  const isAlreadyPosted = selected?.status === 'Posted';

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Posting Jurnal Pembelian' }]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <FileCheck2 className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Posting Jurnal Pembelian
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Tahap akhir pemeriksaan dan posting jurnal ke Buku Besar, saldo akun, serta Laporan Keuangan.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              Siap Posting: {journals.filter((j) => j.status === 'Draft').length}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
              Posted: {journals.filter((j) => j.status === 'Posted').length}
            </span>
          </div>
        </div>

        <TransactionRoadmap
          statusTransaksi={selected?.transaksi?.status_transaksi || 'Disetujui'}
          hasJournal={Boolean(selected)}
          journalStatus={selected?.status}
        />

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
              <span>{feedback.text}</span>
            </div>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4 opacity-60" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 4 COLS: Queue */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">Antrean & Riwayat Posting</h2>
            {listLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                Memuat daftar jurnal...
              </div>
            ) : journals.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Belum ada jurnal pembelian yang disetujui untuk diposting.
              </div>
            ) : (
              <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
                {journals.map((j) => {
                  const active = selected?.id === j.id;
                  return (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => loadData(j.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition space-y-1 ${
                        active
                          ? 'bg-emerald-50/80 border-emerald-300 shadow-xs'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900">{j.nomor_jurnal}</span>
                        <StatusBadge status={j.status} size="xs" />
                      </div>
                      <p className="text-[11px] text-slate-600 truncate">
                        {j.transaksi?.nomor_transaksi} &bull; {j.transaksi?.kontak?.nama || j.transaksi?.pelanggan}
                      </p>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">
                          {new Date(j.tanggal).toLocaleDateString('id-ID')}
                        </span>
                        <span className="font-mono font-bold text-emerald-700">
                          Rp {j.total_debit.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* RIGHT 8 COLS: Sections A-F */}
          <div className="lg:col-span-8 space-y-6">
            {!selected ? (
              <div className="bg-white rounded-3xl p-12 border border-slate-200/80 text-center text-xs text-slate-400">
                Pilih jurnal di sebelah kiri untuk melakukan pemeriksaan akhir dan posting.
              </div>
            ) : (
              <>
                {/* A. Informasi Transaksi & B. Hasil Jurnal */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      A. Informasi Transaksi & B. Hasil Jurnal Otomatis
                    </h3>
                    <StatusBadge status={selected.status} />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Transaksi</span>
                      <span className="font-mono font-bold text-slate-900">
                        {selected.transaksi?.nomor_transaksi || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Faktur</span>
                      <span className="font-bold text-slate-900">
                        {selected.transaksi?.nomor_faktur || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Tanggal Pembelian</span>
                      <span className="font-semibold">
                        {new Date(selected.transaksi?.tanggal || selected.tanggal).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Pemasok</span>
                      <span className="font-bold">
                        {selected.transaksi?.kontak?.nama || selected.transaksi?.pelanggan || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Kasir Pembuat</span>
                      <span className="font-semibold">
                        {selected.transaksi?.pengguna?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Validator Persetujuan</span>
                      <span className="font-semibold">
                        {selected.transaksi?.validator?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Total Transaksi</span>
                      <span className="font-mono font-bold text-emerald-700">
                        Rp {(selected.transaksi?.total ?? totalDebit).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Status Validasi</span>
                      <StatusBadge status={selected.transaksi?.status_transaksi || 'Disetujui'} size="xs" />
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                        <tr>
                          <th className="py-2.5 px-3">Kode Akun</th>
                          <th className="py-2.5 px-3">Nama Akun</th>
                          <th className="py-2.5 px-3 text-right">Debit</th>
                          <th className="py-2.5 px-3 text-right">Kredit</th>
                          <th className="py-2.5 px-3">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selected.details.map((line) => (
                          <tr key={line.id}>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                              {line.coa.kode_akun}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {line.coa.nama_akun}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold">
                              {line.debit > 0 ? `Rp ${line.debit.toLocaleString('id-ID')}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold">
                              {line.kredit > 0 ? `Rp ${line.kredit.toLocaleString('id-ID')}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{line.keterangan || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-extrabold">
                        <tr>
                          <td colSpan={2} className="py-2.5 px-3 text-right">
                            Total
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                            Rp {totalDebit.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                            Rp {totalKredit.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusBadge status={isBalanced ? 'Seimbang' : 'Tidak Seimbang'} size="xs" />
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                {/* C. Pemeriksaan Akhir Sebelum Posting */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4.5 h-4.5 text-emerald-600" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        C. Pemeriksaan Akhir Sebelum Posting
                      </h3>
                    </div>
                    {preCheck && <StatusBadge status={preCheck.overallStatus} />}
                  </div>

                  {preCheck && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {preCheck.checks.map((c, idx) => (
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
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">
                              {idx + 1}. {c.label}
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">{c.reason}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* D. Dokumen Pendukung & E. Informasi Posting */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900">D. Dokumen Pendukung</h3>
                    {!selected.transaksi || selected.transaksi.dokumen.length === 0 ? (
                      <p className="text-xs text-slate-400">Tidak ada dokumen terlampir.</p>
                    ) : (
                      <div className="space-y-2">
                        {selected.transaksi.dokumen.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                              <span className="font-semibold text-slate-800 truncate">{d.nama_file}</span>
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
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold flex-shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" /> Preview
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900">E. Informasi Posting</h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Nomor Jurnal</span>
                        <span className="font-mono font-bold text-slate-900">{selected.nomor_jurnal}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Periode Akuntansi</span>
                        <span className="font-bold text-slate-800">
                          {selected.periode?.nama_periode || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Status Posting</span>
                        <StatusBadge status={selected.status} size="xs" />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Tanggal Posting</span>
                        <span className="font-semibold text-slate-800">
                          {selected.posted_at
                            ? new Date(selected.posted_at).toLocaleString('id-ID')
                            : 'Otomatis saat posting'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Diposting Oleh</span>
                        <span className="font-semibold text-slate-800">
                          {selected.posted_by || 'Otomatis saat posting'}
                        </span>
                      </div>
                    </div>
                  </section>
                </div>

                {/* F. Tombol Tindakan */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Posting (Opsional)
                      </label>
                      <input
                        type="text"
                        disabled={isAlreadyPosted}
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Catatan tambahan posting jurnal..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  {isAlreadyPosted ? (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                      <span>
                        Jurnal ini sudah berstatus <strong>Posted</strong> pada{' '}
                        {selected.posted_at ? new Date(selected.posted_at).toLocaleString('id-ID') : '-'} oleh{' '}
                        <strong>{selected.posted_by}</strong>. Posting ganda dicegah oleh sistem.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
                      <button
                        type="button"
                        disabled={savingDraft}
                        onClick={handleSaveAsDraft}
                        className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs inline-flex items-center justify-center gap-2"
                      >
                        {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        <span>Simpan sebagai Draft</span>
                      </button>

                      <button
                        type="button"
                        disabled={!preCheck?.allValid}
                        onClick={() => setShowConfirmModal(true)}
                        className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Send className="w-4 h-4" />
                        <span>Posting Jurnal</span>
                      </button>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Popup Konfirmasi Posting Jurnal (Section 6F) */}
      {showConfirmModal && selected && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                Konfirmasi Posting Jurnal
              </h3>
              <button onClick={() => setShowConfirmModal(false)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Nomor Transaksi:</span>
                <span className="font-mono font-bold text-slate-900">
                  {selected.transaksi?.nomor_transaksi || '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nomor Jurnal:</span>
                <span className="font-mono font-bold text-slate-900">{selected.nomor_jurnal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Debit:</span>
                <span className="font-mono font-bold text-slate-900">
                  Rp {totalDebit.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Kredit:</span>
                <span className="font-mono font-bold text-slate-900">
                  Rp {totalKredit.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                <span className="text-slate-500 font-semibold">Status Keseimbangan:</span>
                <StatusBadge status={isBalanced ? 'SEIMBANG' : 'TIDAK SEIMBANG'} />
              </div>
            </div>

            <div
              className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${
                isBalanced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {isBalanced
                ? 'Dengan mengonfirmasi, jurnal ini akan berstatus Posted, masuk ke Buku Besar, memperbarui saldo akun, serta memengaruhi Laporan Keuangan secara permanen.'
                : 'Total Debit dan Kredit TIDAK SEIMBANG. Proses posting diblokir sampai jurnal seimbang.'}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!isBalanced || postingSubmitting}
                onClick={handleConfirmPosting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {postingSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Konfirmasi Posting</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </DashboardShell>
  );
}
