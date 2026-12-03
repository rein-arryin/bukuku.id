'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Search,
  TrendingUp,
  Loader2,
  Calendar,
  Landmark,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import { LoadingScreen, AuthErrorScreen, AccessDeniedScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';

interface CoaOption {
  id: string;
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: string;
  saldo_normal: string;
  saldo_awal: number;
}

interface MutasiRow {
  id: string;
  id_jurnal: string;
  tanggal: string;
  nomor_jurnal: string;
  jenis_jurnal: string;
  keterangan: string;
  debit: number;
  kredit: number;
  saldo: number;
}

interface ChartPoint {
  label: string;
  saldo: number;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function BalanceSparkChart({ points }: { points: ChartPoint[] }) {
  if (points.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400">
        Belum ada data grafik saldo pada periode ini.
      </div>
    );
  }

  const width = 760;
  const height = 220;
  const padX = 48;
  const padY = 24;
  const values = points.map((p) => p.saldo);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 1);
  const span = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.saldo - minVal) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 min-w-[460px]">
        <defs>
          <linearGradient id="saldoAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* Baseline */}
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#e2e8f0"
          strokeWidth="1"
        />
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="#f1f5f9" strokeWidth="1" />

        {areaPath && <path d={areaPath} fill="url(#saldoAreaGrad)" />}
        {coords.length > 1 && (
          <path d={linePath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />
        )}

        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="#ffffff" stroke="#059669" strokeWidth="2.5" />
            <title>{`${c.label}: Rp ${c.saldo.toLocaleString('id-ID')}`}</title>
          </g>
        ))}

        {/* Min/Max labels */}
        <text x={8} y={padY + 4} fontSize="10" fill="#64748b" fontFamily="monospace">
          {Math.round(maxVal).toLocaleString('id-ID')}
        </text>
        <text x={8} y={height - padY + 4} fontSize="10" fill="#64748b" fontFamily="monospace">
          {Math.round(minVal).toLocaleString('id-ID')}
        </text>
      </svg>
      <div className="flex items-center justify-between text-[11px] text-slate-500 px-3 pt-1">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export default function BukuBesarPage() {
  const { loading, authError, accessDenied, user, organisasi } = useDashboardAuth(['Owner', 'Manager']);

  const [accounts, setAccounts] = useState<CoaOption[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<CoaOption | null>(null);
  const [mutasi, setMutasi] = useState<MutasiRow[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [rekap, setRekap] = useState({
    saldo_awal: 0,
    total_debit: 0,
    total_kredit: 0,
    saldo_akhir: 0,
  });

  // Filters
  const [kelompok, setKelompok] = useState('all');
  const [idCoa, setIdCoa] = useState('');
  const [month, setMonth] = useState('all');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [fetching, setFetching] = useState(false);

  const loadLedger = async (overrides?: {
    kelompok?: string;
    id_coa?: string;
    month?: string;
    year?: string;
  }) => {
    setFetching(true);
    try {
      const params = new URLSearchParams();
      params.set('kelompok', overrides?.kelompok ?? kelompok);
      if (overrides?.id_coa ?? idCoa) params.set('id_coa', overrides?.id_coa ?? idCoa);
      params.set('month', overrides?.month ?? month);
      params.set('year', overrides?.year ?? year);

      const res = await fetch(`/api/buku-besar?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setAccounts(data.accounts || []);
        setSelectedAccount(data.selectedAccount || null);
        if (data.selectedAccount && !(overrides?.id_coa ?? idCoa)) {
          setIdCoa(data.selectedAccount.id);
        }
        setMutasi(data.mutasi || []);
        setRekap(data.rekap || { saldo_awal: 0, total_debit: 0, total_kredit: 0, saldo_akhir: 0 });
        setChartData(data.chartData || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (user && !accessDenied) {
      loadLedger();
    }
  }, [user, accessDenied]);

  const periodLabel = useMemo(() => {
    const m = month === 'all' ? 'Semua Bulan' : MONTH_NAMES[parseInt(month, 10) - 1];
    const y = year === 'all' ? 'Semua Tahun' : year;
    return `${m} ${y}`;
  }, [month, year]);

  if (loading) return <LoadingScreen title="Memuat Buku Besar..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;
  if (accessDenied) return <AccessDeniedScreen role={user.role} />;

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Buku Besar' }]}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <BookMarked className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Buku Besar (General Ledger)
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Mutasi akun dan saldo berjalan yang bersumber eksklusif dari jurnal berstatus <strong>Posted</strong>.
              </p>
            </div>
          </div>

          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold self-start">
            Hanya Jurnal Posted
          </span>
        </div>

        {/* A. Filter Buku Besar */}
        <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h2>A. Filter Buku Besar</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Bulan Periode</label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-medium"
              >
                <option value="all">Semua Bulan</option>
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={String(i + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Tahun Periode</label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-medium"
              >
                <option value="all">Semua Tahun</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Tipe Akun</label>
              <select
                value={kelompok}
                onChange={(e) => {
                  const val = e.target.value;
                  setKelompok(val);
                  setIdCoa('');
                  loadLedger({ kelompok: val, id_coa: '' });
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-medium"
              >
                <option value="all">Semua Tipe Akun</option>
                <option value="Aset">Aset</option>
                <option value="Liabilitas">Liabilitas</option>
                <option value="Ekuitas">Ekuitas</option>
                <option value="Pendapatan">Pendapatan</option>
                <option value="HPP">HPP</option>
                <option value="Beban">Beban</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pilih Akun</label>
              <select
                value={idCoa}
                onChange={(e) => setIdCoa(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-medium"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.kode_akun} - {a.nama_akun}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                disabled={fetching}
                onClick={() => loadLedger()}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition inline-flex items-center justify-center gap-1.5"
              >
                {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Search</span>
              </button>
            </div>
          </div>
        </section>

        {/* B. Informasi Akun & E. Rekap Buku Besar */}
        {selectedAccount && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2">
                <Landmark className="w-4 h-4 text-emerald-600" />
                <h2>B. Informasi Akun</h2>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Kode Akun</span>
                  <span className="font-mono font-bold text-slate-900">{selectedAccount.kode_akun}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Nama Akun</span>
                  <span className="font-bold text-slate-900">{selectedAccount.nama_akun}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tipe Akun</span>
                  <span className="font-semibold text-slate-800">
                    {selectedAccount.kelompok_akun} (Saldo Normal: {selectedAccount.saldo_normal})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Saldo Awal Periode</span>
                  <span className="font-mono font-bold text-slate-900">
                    Rp {rekap.saldo_awal.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Periode Dipilih</span>
                  <StatusBadge status={periodLabel} size="xs" />
                </div>
              </div>
            </section>

            {/* E. Rekap Buku Besar */}
            <section className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
                <span className="text-[11px] font-semibold text-slate-500 block">Saldo Awal</span>
                <p className="text-base font-extrabold font-mono text-slate-900 mt-1">
                  Rp {rekap.saldo_awal.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
                <span className="text-[11px] font-semibold text-slate-500 block">Total Debit</span>
                <p className="text-base font-extrabold font-mono text-emerald-700 mt-1">
                  Rp {rekap.total_debit.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
                <span className="text-[11px] font-semibold text-slate-500 block">Total Kredit</span>
                <p className="text-base font-extrabold font-mono text-rose-700 mt-1">
                  Rp {rekap.total_kredit.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="bg-slate-900 text-white rounded-3xl p-5 border border-slate-800 shadow-sm">
                <span className="text-[11px] font-semibold text-slate-400 block">Saldo Akhir</span>
                <p className="text-base font-extrabold font-mono text-emerald-400 mt-1">
                  Rp {rekap.saldo_akhir.toLocaleString('id-ID')}
                </p>
              </div>
            </section>
          </div>
        )}

        {/* D. Grafik Saldo Akun */}
        <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                D. Grafik Perubahan Saldo Akun ({selectedAccount?.nama_akun || '-'})
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">{periodLabel}</span>
          </div>
          <BalanceSparkChart points={chartData} />
        </section>

        {/* C. Mutasi Akun */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">C. Mutasi Akun</h2>
              <p className="text-xs text-slate-500">
                Menampilkan {mutasi.length} mutasi dari jurnal yang sudah diposting
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-5">Tanggal</th>
                  <th className="py-3.5 px-4">Nomor Jurnal</th>
                  <th className="py-3.5 px-4">Keterangan</th>
                  <th className="py-3.5 px-4 text-right">Debit</th>
                  <th className="py-3.5 px-4 text-right">Kredit</th>
                  <th className="py-3.5 px-5 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/50 font-semibold text-slate-600">
                  <td className="py-3 px-5">-</td>
                  <td className="py-3 px-4 font-mono">SALDO AWAL</td>
                  <td className="py-3 px-4">Saldo awal periode {periodLabel}</td>
                  <td className="py-3 px-4 text-right font-mono">-</td>
                  <td className="py-3 px-4 text-right font-mono">-</td>
                  <td className="py-3 px-5 text-right font-mono font-bold text-slate-900">
                    Rp {rekap.saldo_awal.toLocaleString('id-ID')}
                  </td>
                </tr>

                {mutasi.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Belum ada mutasi jurnal posted untuk akun ini pada periode {periodLabel}.
                    </td>
                  </tr>
                ) : (
                  mutasi.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5 whitespace-nowrap text-slate-600">
                        {new Date(m.tanggal).toLocaleDateString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {m.nomor_jurnal}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{m.keterangan}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-700">
                        {m.debit > 0 ? `Rp ${m.debit.toLocaleString('id-ID')}` : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-rose-700">
                        {m.kredit > 0 ? `Rp ${m.kredit.toLocaleString('id-ID')}` : '-'}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-extrabold text-slate-900">
                        Rp {m.saldo.toLocaleString('id-ID')}
                      </td>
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
