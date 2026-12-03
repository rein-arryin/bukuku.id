'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpenCheck,
  Printer,
  ArrowRight,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import TransactionRoadmap from '@/components/TransactionRoadmap';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';

interface JurnalItem {
  id: string;
  nomor_jurnal: string;
  tanggal: string;
  keterangan: string;
  status: string;
  jenis_jurnal: string;
  jurnal_asal_id?: string | null;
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
    coa: { id: string; kode_akun: string; nama_akun: string; kelompok_akun: string };
  }>;
  transaksi?: {
    id: string;
    nomor_transaksi: string;
    nomor_faktur?: string | null;
    tanggal: string;
    pelanggan?: string | null;
    metode_bayar: string;
    jenis_pembelian: string;
    status_pembayaran: string;
    total: number;
    status_transaksi: string;
    pengguna?: { nama_lengkap: string };
    validator?: { nama_lengkap: string } | null;
    kontak?: { nama: string } | null;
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
  } | null;
}

export default function JurnalOtomatisPembelianPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner', 'Manager']);

  const [journals, setJournals] = useState<JurnalItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [catatan, setCatatan] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Reversing journal modal for Posted journals
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadJournals = async () => {
    setListLoading(true);
    try {
      const res = await fetch('/api/jurnal-pembelian');
      const data = await res.json();
      if (res.ok && data.journals) {
        setJournals(data.journals);
        if (data.journals.length > 0 && !selectedId) {
          setSelectedId(data.journals[0].id);
          setCatatan(data.journals[0].catatan || '');
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    if (user && !accessDenied) {
      loadJournals();
    }
  }, [user, accessDenied]);

  const selected = journals.find((j) => j.id === selectedId) || journals[0] || null;

  useEffect(() => {
    if (selected) {
      setCatatan(selected.catatan || '');
    }
  }, [selected?.id]);

  const handleSaveNote = async () => {
    if (!selected || selected.status === 'Posted') return;
    setSavingNote(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/jurnal-pembelian', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selected.id, catatan, action: 'update_note' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan catatan.');
      setFeedback({ type: 'success', text: data.message });
      loadJournals();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan catatan.',
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !reverseReason.trim()) return;
    setReversing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/jurnal-pembelian', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selected.id,
          action: 'reverse',
          alasan_pembalik: reverseReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat jurnal pembalik.');
      setShowReverseModal(false);
      setReverseReason('');
      setFeedback({ type: 'success', text: data.message });
      await loadJournals();
      if (data.jurnal?.id) setSelectedId(data.jurnal.id);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat jurnal pembalik.',
      });
    } finally {
      setReversing(false);
    }
  };

  if (loading) return <LoadingScreen title="Memuat Jurnal Otomatis Pembelian..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  const totalDebit = selected ? selected.details.reduce((s, d) => s + d.debit, 0) : 0;
  const totalKredit = selected ? selected.details.reduce((s, d) => s + d.kredit, 0) : 0;

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Jurnal Otomatis Pembelian' }]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <BookOpenCheck className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Jurnal Otomatis Pembelian
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Tinjau pembentukan jurnal otomatis dari transaksi pembelian yang telah disetujui sebelum posting.
              </p>
            </div>
          </div>

          {selected && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>Cetak Preview Jurnal</span>
              </button>

              {selected.status === 'Draft' ? (
                <Link
                  href={`/dashboard/posting-jurnal?id=${selected.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition"
                >
                  <span>Posting Jurnal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowReverseModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Buat Jurnal Pembalik</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="print:hidden">
          <TransactionRoadmap
            statusTransaksi={selected?.transaksi?.status_transaksi || 'Disetujui'}
            hasJournal={Boolean(selected)}
            journalStatus={selected?.status}
          />
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-semibold print:hidden ${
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
              <span>{feedback.text}</span>
            </div>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4 opacity-60" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 4 COLS: Journal Selector */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-3 print:hidden">
            <h2 className="text-sm font-extrabold text-slate-900">Daftar Jurnal Pembelian</h2>
            {listLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                Memuat jurnal...
              </div>
            ) : journals.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Belum ada jurnal pembelian. Setujui transaksi pembelian terlebih dahulu di menu Validasi Transaksi.
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {journals.map((j) => {
                  const active = selected?.id === j.id;
                  return (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => setSelectedId(j.id)}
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
                        {j.transaksi?.nomor_transaksi || j.jenis_jurnal} &bull;{' '}
                        {j.transaksi?.kontak?.nama || j.transaksi?.pelanggan || '-'}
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

          {/* RIGHT 8 COLS: Sections A-G */}
          <div className="lg:col-span-8 space-y-6">
            {!selected ? (
              <div className="bg-white rounded-3xl p-12 border border-slate-200/80 text-center text-xs text-slate-400">
                Pilih salah satu jurnal di sebelah kiri untuk melihat detail pembentukan jurnal otomatis.
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6 print:border-none print:shadow-none">
                {/* Print Header */}
                <div className="hidden print:block text-center border-b pb-4">
                  <h2 className="text-lg font-black uppercase">{organisasi.nama_usaha}</h2>
                  <h3 className="text-base font-bold text-emerald-800">
                    PREVIEW JURNAL OTOMATIS PEMBELIAN ({selected.status.toUpperCase()})
                  </h3>
                  <p className="text-xs text-slate-500">{selected.nomor_jurnal}</p>
                </div>

                {/* A. Informasi Transaksi Sumber */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      A. Informasi Transaksi Sumber
                    </h3>
                    <StatusBadge status={selected.transaksi?.status_transaksi || selected.status} />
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
                      <span className="font-semibold text-slate-800">
                        {new Date(selected.transaksi?.tanggal || selected.tanggal).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nama Pemasok</span>
                      <span className="font-bold text-slate-900">
                        {selected.transaksi?.kontak?.nama || selected.transaksi?.pelanggan || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Pembuat Transaksi</span>
                      <span className="font-semibold text-slate-800">
                        {selected.transaksi?.pengguna?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Pihak Memvalidasi</span>
                      <span className="font-semibold text-slate-800">
                        {selected.transaksi?.validator?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Total Transaksi</span>
                      <span className="font-mono font-bold text-emerald-700">
                        Rp {(selected.transaksi?.total ?? selected.total_debit).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Status Transaksi</span>
                      <span className="font-bold text-slate-900">
                        {selected.transaksi?.status_transaksi || selected.status}
                      </span>
                    </div>
                  </div>
                </section>

                {/* B. Aturan Jurnal */}
                <section className="space-y-2">
                  <h3 className="text-sm font-extrabold text-slate-900">B. Aturan Jurnal</h3>
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                    <p className="font-bold">Aturan Pemetaan Akun Otomatis:</p>
                    <p>{selected.aturan_jurnal || 'Pembelian barang dipetakan sesuai metode bayar & COA aktif.'}</p>
                    <p className="text-[11px] text-emerald-800 pt-1">
                      Referensi: Pembelian Tunai (Debit Persediaan, Kredit Kas/Bank) &bull; Pembelian Kredit (Debit Persediaan, Kredit Utang Usaha) &bull; Pajak/Biaya Tambahan dipetakan ke PPN Masukan & Biaya Angkut.
                    </p>
                  </div>
                </section>

                {/* C. Detail Barang */}
                {selected.transaksi && selected.transaksi.details.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-extrabold text-slate-900">C. Detail Barang</h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                          <tr>
                            <th className="py-2 px-3">Barang</th>
                            <th className="py-2 px-3 text-center">Qty</th>
                            <th className="py-2 px-3 text-right">Harga Satuan</th>
                            <th className="py-2 px-3 text-right">Diskon</th>
                            <th className="py-2 px-3 text-right">Pajak</th>
                            <th className="py-2 px-3 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selected.transaksi.details.map((d) => (
                            <tr key={d.id}>
                              <td className="py-2 px-3 font-medium">
                                {d.kode_barang ? `[${d.kode_barang}] ` : ''}
                                {d.deskripsi_item}
                              </td>
                              <td className="py-2 px-3 text-center">
                                {d.kuantitas} {d.satuan}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                Rp {d.harga_satuan.toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-rose-600">
                                Rp {(d.diskon || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                Rp {(d.pajak || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold">
                                Rp {d.subtotal.toLocaleString('id-ID')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* D. Hasil Jurnal Otomatis */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900">D. Hasil Jurnal Otomatis</h3>
                    <StatusBadge status={selected.status} size="xs" />
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                        <tr>
                          <th className="py-2.5 px-3">Tanggal</th>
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
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                              {new Date(selected.tanggal).toLocaleDateString('id-ID')}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                              {line.coa.kode_akun}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {line.coa.nama_akun}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                              {line.debit > 0 ? `Rp ${line.debit.toLocaleString('id-ID')}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                              {line.kredit > 0 ? `Rp ${line.kredit.toLocaleString('id-ID')}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {line.keterangan || selected.keterangan}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-extrabold">
                        <tr>
                          <td colSpan={3} className="py-2.5 px-3 text-right">
                            Total Debit & Kredit
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                            Rp {totalDebit.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                            Rp {totalKredit.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusBadge
                              status={Math.abs(totalDebit - totalKredit) < 0.01 ? 'Seimbang' : 'Tidak Seimbang'}
                              size="xs"
                            />
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                {/* E. Informasi Tambahan */}
                <section className="space-y-2">
                  <h3 className="text-sm font-extrabold text-slate-900">E. Informasi Tambahan</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Metode Pembayaran</span>
                      <span className="font-bold">{selected.transaksi?.metode_bayar || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Jenis Pembelian</span>
                      <span className="font-bold">{selected.transaksi?.jenis_pembelian || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Periode Akuntansi</span>
                      <span className="font-bold">{selected.periode?.nama_periode || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Status Jurnal</span>
                      <StatusBadge status={selected.status} size="xs" />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Sumber Pembentukan</span>
                      <span className="font-bold">Otomatis ({selected.jenis_jurnal})</span>
                    </div>
                  </div>
                </section>

                {/* F. Catatan */}
                <section className="space-y-2 print:hidden">
                  <h3 className="text-sm font-extrabold text-slate-900">F. Catatan Jurnal</h3>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      disabled={selected.status === 'Posted'}
                      value={catatan}
                      onChange={(e) => setCatatan(e.target.value)}
                      placeholder="Tambahkan catatan informasi mengenai jurnal..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:bg-slate-100"
                    />
                    {selected.status === 'Draft' && (
                      <button
                        type="button"
                        disabled={savingNote}
                        onClick={handleSaveNote}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700"
                      >
                        {savingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>Simpan Catatan</span>
                      </button>
                    )}
                  </div>
                  {selected.status === 'Posted' && (
                    <p className="text-[11px] text-slate-500">
                      Jurnal yang sudah berstatus Posted tidak dapat diedit secara langsung. Gunakan tombol <strong>Buat Jurnal Pembalik</strong> jika diperlukan koreksi.
                    </p>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Buat Jurnal Pembalik */}
      {showReverseModal && selected && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                Buat Jurnal Pembalik ({selected.nomor_jurnal})
              </h3>
              <button onClick={() => setShowReverseModal(false)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sesuai prinsip akuntansi, jurnal yang sudah diposting tidak boleh diedit langsung. Sistem akan membuat jurnal pembalik otomatis dengan posisi Debit & Kredit terbalik.
            </p>
            <form onSubmit={handleCreateReversal} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alasan Pembuatan Jurnal Pembalik *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Contoh: Koreksi kesalahan nilai faktur pembelian..."
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReverseModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={reversing}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {reversing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Konfirmasi Jurnal Pembalik
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
