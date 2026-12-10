'use client';

import React, { useEffect, useState } from 'react';
import {
  History,
  Search,
  CheckCircle2,
  Clock,
  Lock,
  Loader2,
  Calendar,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';

interface AuditLogRow {
  id: string;
  nama_pengguna: string;
  role_pengguna: string;
  aktivitas: string;
  objek: string;
  keterangan: string;
  created_at: string;
}

interface TimelineTransaction {
  id: string;
  nomor_transaksi: string;
  nomor_faktur?: string | null;
  pelanggan?: string | null;
  total: number;
  status_transaksi: string;
  created_at: string;
  tanggal_pengajuan?: string | null;
  tanggal_validasi?: string | null;
  tanggal_posting?: string | null;
  catatan_validasi?: string | null;
  pengguna?: { nama_lengkap: string; role: string } | null;
  validator?: { nama_lengkap: string; role: string } | null;
  poster?: { nama_lengkap: string; role: string } | null;
  kontak?: { nama: string } | null;
  jurnal?: {
    id: string;
    nomor_jurnal: string;
    status: string;
    created_at: string;
    posted_at?: string | null;
    posted_by?: string | null;
  } | null;
  validasi_history: Array<{
    id: string;
    nama_pengguna: string;
    role_pengguna: string;
    tindakan: string;
    catatan?: string | null;
    created_at: string;
  }>;
}

export default function AuditTrailPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner', 'Manager']);

  const [preset, setPreset] = useState('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [fetching, setFetching] = useState(true);

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [timelines, setTimelines] = useState<TimelineTransaction[]>([]);
  const [selectedTrxId, setSelectedTrxId] = useState<string | null>(null);

  const loadAudit = async (overridePreset?: string) => {
    setFetching(true);
    try {
      const p = overridePreset ?? preset;
      const params = new URLSearchParams();
      params.set('preset', p);
      if (p === 'custom') {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      }
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/audit-trail?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setLogs(data.logs || []);
        setTimelines(data.timelines || []);
        if (data.timelines?.length > 0 && !selectedTrxId) {
          setSelectedTrxId(data.timelines[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (user && !accessDenied) {
      loadAudit();
    }
  }, [user, accessDenied]);

  if (loading) return <LoadingScreen title="Memuat Audit Trail..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  const selectedTimeline = timelines.find((t) => t.id === selectedTrxId) || timelines[0] || null;

  // Build 6-stage process timeline for selected transaction (Section 8D)
  const buildProcessSteps = (trx: TimelineTransaction) => {
    const returnOrRejectOrApprove = trx.validasi_history.find((h) =>
      ['Dikembalikan untuk Perbaikan', 'Ditolak', 'Disetujui'].includes(h.tindakan)
    );
    const latestDecision = [...trx.validasi_history]
      .reverse()
      .find((h) => ['Dikembalikan untuk Perbaikan', 'Ditolak', 'Disetujui'].includes(h.tindakan));

    return [
      {
        step: 1,
        title: 'Transaksi dibuat oleh kasir',
        done: true,
        actor: trx.pengguna?.nama_lengkap || '-',
        time: trx.created_at,
        note: 'Input transaksi pembelian',
      },
      {
        step: 2,
        title: 'Transaksi diajukan untuk validasi',
        done: Boolean(trx.tanggal_pengajuan) || trx.status_transaksi !== 'Draft',
        actor: trx.pengguna?.nama_lengkap || '-',
        time: trx.tanggal_pengajuan || null,
        note: trx.tanggal_pengajuan ? 'Diajukan ke manajer/pemilik' : 'Masih berstatus Draft',
      },
      {
        step: 3,
        title: 'Transaksi diperiksa manager atau pemilik',
        done: Boolean(trx.validator || returnOrRejectOrApprove),
        actor: trx.validator?.nama_lengkap || latestDecision?.nama_pengguna || '-',
        time: trx.tanggal_validasi || latestDecision?.created_at || null,
        note: trx.validator ? 'Pemeriksaan sistem & dokumen selesai' : 'Menunggu pemeriksaan',
      },
      {
        step: 4,
        title: 'Transaksi dikembalikan, ditolak, atau disetujui',
        done: Boolean(latestDecision),
        actor: latestDecision?.nama_pengguna || trx.validator?.nama_lengkap || '-',
        time: latestDecision?.created_at || trx.tanggal_validasi || null,
        note: latestDecision ? `${latestDecision.tindakan}: ${latestDecision.catatan || '-'}` : 'Belum diputuskan',
      },
      {
        step: 5,
        title: 'Jurnal otomatis dibentuk',
        done: Boolean(trx.jurnal),
        actor: trx.validator?.nama_lengkap || '-',
        time: trx.jurnal?.created_at || null,
        note: trx.jurnal ? `Nomor Jurnal: ${trx.jurnal.nomor_jurnal} (${trx.jurnal.status})` : 'Menunggu persetujuan',
      },
      {
        step: 6,
        title: 'Jurnal diposting',
        done: Boolean(trx.jurnal?.status === 'Posted'),
        actor: trx.poster?.nama_lengkap || trx.jurnal?.posted_by || '-',
        time: trx.tanggal_posting || trx.jurnal?.posted_at || null,
        note: trx.jurnal?.status === 'Posted' ? 'Masuk Buku Besar & Laporan Keuangan' : 'Belum diposting',
      },
    ];
  };

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Audit Trail' }]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <History className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Audit Trail & Jejak Aktivitas
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekaman kronologis permanen seluruh aktivitas transaksi, validasi, persetujuan, dan posting jurnal.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold self-start">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            Log Permanen (Read-Only)
          </span>
        </div>

        {/* A. Filter Periode */}
        <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mr-1">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <span>Periode:</span>
              </div>
              {[
                { id: 'today', label: 'Hari Ini' },
                { id: 'week', label: 'Minggu Ini' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'year', label: 'Tahun Ini' },
                { id: 'custom', label: 'Rentang Khusus' },
                { id: 'all', label: 'Semua Waktu' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPreset(opt.id);
                    if (opt.id !== 'custom') loadAudit(opt.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    preset === opt.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              {preset === 'custom' && (
                <>
                  <label className="flex flex-col">
                    <span className="mb-1 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                      Tanggal mulai
                    </span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      title="Tanggal mulai"
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </label>
                  <label className="flex flex-col">
                    <span className="mb-1 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                      Tanggal akhir
                    </span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      title="Tanggal akhir"
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </label>
                </>
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari pengguna, aktivitas, objek..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadAudit()}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => loadAudit()}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Terapkan
              </button>
            </div>
          </div>
        </section>

        {/* B, C, D, E: Timeline Perjalanan Transaksi & Riwayat Persetujuan */}
        {timelines.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Selector */}
            <aside className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">
                Informasi Transaksi ({timelines.length})
              </h2>
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {timelines.map((t) => {
                  const active = selectedTimeline?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTrxId(t.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition space-y-1 ${
                        active
                          ? 'bg-emerald-50/80 border-emerald-300 shadow-xs'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900">
                          {t.nomor_transaksi}
                        </span>
                        <StatusBadge status={t.status_transaksi} size="xs" />
                      </div>
                      <p className="text-[11px] text-slate-600 truncate">
                        Faktur: {t.nomor_faktur || '-'} &bull; {t.kontak?.nama || t.pelanggan || '-'}
                      </p>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">
                          Jurnal: {t.jurnal?.nomor_jurnal || '-'}
                        </span>
                        <span className="font-mono font-bold text-emerald-700">
                          Rp {t.total.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right 8 cols: B, D, E */}
            {selectedTimeline && (
              <div className="lg:col-span-8 space-y-6">
                {/* B & C summary */}
                <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Ringkasan Aktivitas & Informasi Transaksi
                      </h3>
                      <p className="text-[11px] text-slate-500">{selectedTimeline.nomor_transaksi}</p>
                    </div>
                    <StatusBadge status={selectedTimeline.status_transaksi} />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Transaksi</span>
                      <span className="font-mono font-bold">{selectedTimeline.nomor_transaksi}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Faktur</span>
                      <span className="font-bold">{selectedTimeline.nomor_faktur || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Pemasok</span>
                      <span className="font-bold">
                        {selectedTimeline.kontak?.nama || selectedTimeline.pelanggan || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Total Transaksi</span>
                      <span className="font-mono font-bold text-emerald-700">
                        Rp {selectedTimeline.total.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Nomor Jurnal</span>
                      <span className="font-mono font-bold">
                        {selectedTimeline.jurnal?.nomor_jurnal || 'Belum terbentuk'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Kasir Pembuat</span>
                      <span className="font-semibold">
                        {selectedTimeline.pengguna?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Validator</span>
                      <span className="font-semibold">
                        {selectedTimeline.validator?.nama_lengkap || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Diposting Oleh</span>
                      <span className="font-semibold">
                        {selectedTimeline.poster?.nama_lengkap || selectedTimeline.jurnal?.posted_by || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Waktu Posting</span>
                      <span className="font-semibold">
                        {selectedTimeline.tanggal_posting
                          ? new Date(selectedTimeline.tanggal_posting).toLocaleString('id-ID')
                          : '-'}
                      </span>
                    </div>
                  </div>

                  {/* D. Alur Proses (6-step vertical timeline) */}
                  <div className="space-y-3 pt-2">
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Alur Proses Transaksi
                    </h4>
                    <div className="space-y-2.5">
                      {buildProcessSteps(selectedTimeline).map((st) => (
                        <div
                          key={st.step}
                          className={`flex items-start gap-3 p-3 rounded-2xl border text-xs ${
                            st.done
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-slate-50 border-slate-200/80 opacity-75'
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                              st.done ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-white'
                            }`}
                          >
                            {st.done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                              <span className="font-bold text-slate-900">
                                {st.step}. {st.title}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {st.time ? new Date(st.time).toLocaleString('id-ID') : 'Menunggu'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Pelaksana: <strong>{st.actor}</strong> &bull; {st.note}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* E. Riwayat Persetujuan */}
                  <div className="space-y-2 pt-2">
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Riwayat Persetujuan & Pengajuan ({selectedTimeline.validasi_history.length})
                    </h4>
                    {selectedTimeline.validasi_history.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada riwayat validasi.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedTimeline.validasi_history.map((h) => (
                          <div
                            key={h.id}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <StatusBadge status={h.tindakan} size="xs" />
                                <span className="font-bold text-slate-900">{h.nama_pengguna}</span>
                                <span className="text-[11px] text-slate-500">({h.role_pengguna})</span>
                              </div>
                              {h.catatan && <p className="text-[11px] text-slate-600 mt-1">{h.catatan}</p>}
                            </div>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              {new Date(h.created_at).toLocaleString('id-ID')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* F. Log Audit Trail */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Log Audit Trail</h2>
              <p className="text-xs text-slate-500">
                Catatan aktivitas otomatis sistem ({logs.length} entri). Log tidak dapat diubah atau dihapus.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-5">Waktu</th>
                  <th className="py-3.5 px-4">Pengguna</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Aktivitas</th>
                  <th className="py-3.5 px-4">Objek</th>
                  <th className="py-3.5 px-5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fetching ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                      Memuat log audit trail...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      Belum ada aktivitas tercatat pada periode ini.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5 whitespace-nowrap text-slate-500">
                        {new Date(log.created_at).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">{log.nama_pengguna}</td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {log.role_pengguna}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-emerald-800">{log.aktivitas}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-700">{log.objek}</td>
                      <td className="py-3.5 px-5 text-slate-600">{log.keterangan}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
