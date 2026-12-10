'use client';

import { useEffect, useState, useMemo } from 'react';
import { escapeCsvCell } from '@/lib/csv';
import {
  FileText,
  TrendingUp,
  Scale,
  BookOpen,
  Calendar,
  Download,
  Printer,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { UserRole, JenisUsaha } from '@/lib/types';
import DashboardShell from '@/components/DashboardShell';
import ProfitLossChart from '@/components/ProfitLossChart';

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
  alamat?: string;
}

interface AccountItem {
  id: string;
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: string;
  saldo_normal: string;
  nilai?: number;
  saldoAkhir?: number;
}

interface ReportData {
  organisasi: OrgData;
  periode: {
    month: string;
    year: string;
  };
  laba_rugi: {
    pendapatan: AccountItem[];
    total_pendapatan: number;
    hpp: AccountItem[];
    total_hpp: number;
    laba_kotor: number;
    beban_operasional: AccountItem[];
    total_beban: number;
    laba_bersih: number;
  };
  posisi_keuangan: {
    aset: AccountItem[];
    total_aset: number;
    liabilitas: AccountItem[];
    total_liabilitas: number;
    ekuitas: AccountItem[];
    laba_periode_berjalan: number;
    total_ekuitas: number;
    total_pasiva: number;
    is_seimbang: boolean;
  };
  calk: {
    dasar_penyusunan: string;
    kebijakan_aset: string;
    kebijakan_pendapatan: string;
    ringkasan_kas: number;
    total_transaksi_periode: number;
  };
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export default function LaporanKeuanganPage() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [organisasi, setOrganisasi] = useState<OrgData | null>(null);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [activeTab, setActiveTab] = useState<'laba_rugi' | 'posisi_keuangan' | 'calk'>('laba_rugi');

  // Report Data
  const [report, setReport] = useState<ReportData | null>(null);
  const [fetchingReport, setFetchingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // 1. Session check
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
          // RBAC: Staff cannot access financial reports
          if (data.user.role === 'Staff') {
            window.location.href = '/dashboard';
            return;
          }
          setUser(data.user);
          setOrganisasi(data.organisasi);
          loadReports(selectedMonth, selectedYear);
          setLoading(false);
        } else {
          setAuthError(data.error || 'Sesi otentikasi tidak valid.');
          setLoading(false);
        }
      } catch {
        if (!isMounted) return;
        setAuthError('Gagal memverifikasi sesi otentikasi dengan database.');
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

  const loadReports = async (m: string, y: string) => {
    setFetchingReport(true);
    setReportError(null);
    try {
      const res = await fetch(`/api/laporan?month=${m}&year=${y}`);
      const data = await res.json();
      if (res.ok) {
        setReport(data);
      } else {
        setReportError(data.error || 'Gagal memuat laporan keuangan.');
      }
    } catch (err) {
      console.error(err);
      setReportError('Gagal terhubung ke server saat memuat laporan.');
    } finally {
      setFetchingReport(false);
    }
  };

  useEffect(() => {
    if (!loading && user) {
      loadReports(selectedMonth, selectedYear);
    }
  }, [selectedMonth, selectedYear]);

  const periodLabel = useMemo(() => {
    const monthText = selectedMonth === 'all' ? 'Semua Bulan' : MONTH_NAMES[parseInt(selectedMonth) - 1];
    const yearText = selectedYear === 'all' ? 'Semua Tahun' : selectedYear;
    return `${monthText} ${yearText}`;
  }, [selectedMonth, selectedYear]);

  // Export to CSV
  const handleExportCSV = () => {
    if (!report) return;

    let csvContent = '\uFEFF'; // UTF-8 BOM
    csvContent += `${escapeCsvCell('LAPORAN KEUANGAN SAK EMKM - BUKUKU.ID')}\n`;
    csvContent += `${escapeCsvCell(`Nama Usaha: ${report.organisasi.nama_usaha} (${report.organisasi.jenis_usaha})`)}\n`;
    csvContent += `${escapeCsvCell(`Periode: ${periodLabel}`)}\n\n`;

    if (activeTab === 'laba_rugi') {
      csvContent += `"LAPORAN LABA RUGI (INCOME STATEMENT)"\n`;
      csvContent += `"Kode Akun","Nama Akun","Nominal (Rp)"\n`;
      csvContent += `"I. PENDAPATAN USAHA"\n`;
      report.laba_rugi.pendapatan.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.nilai || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"TOTAL PENDAPATAN","",${escapeCsvCell(report.laba_rugi.total_pendapatan.toLocaleString('id-ID'))}\n\n`;

      csvContent += `"II. BEBAN POKOK PENJUALAN (HPP)"\n`;
      report.laba_rugi.hpp.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.nilai || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"TOTAL HPP","",${escapeCsvCell(report.laba_rugi.total_hpp.toLocaleString('id-ID'))}\n`;
      csvContent += `"LABA KOTOR","",${escapeCsvCell(report.laba_rugi.laba_kotor.toLocaleString('id-ID'))}\n\n`;

      csvContent += `"III. BEBAN OPERASIONAL"\n`;
      report.laba_rugi.beban_operasional.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.nilai || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"TOTAL BEBAN OPERASIONAL","",${escapeCsvCell(report.laba_rugi.total_beban.toLocaleString('id-ID'))}\n\n`;
      csvContent += `"LABA / (RUGI) BERSIH USAHA","",${escapeCsvCell(report.laba_rugi.laba_bersih.toLocaleString('id-ID'))}\n`;
    } else if (activeTab === 'posisi_keuangan') {
      csvContent += `"LAPORAN POSISI KEUANGAN (NERACA)"\n`;
      csvContent += `"Kode Akun","Nama Akun","Saldo Akhir (Rp)"\n`;
      csvContent += `"ASET (HARTA)"\n`;
      report.posisi_keuangan.aset.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.saldoAkhir || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"TOTAL ASET","",${escapeCsvCell(report.posisi_keuangan.total_aset.toLocaleString('id-ID'))}\n\n`;

      csvContent += `"LIABILITAS (KEWAJIBAN)"\n`;
      report.posisi_keuangan.liabilitas.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.saldoAkhir || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"TOTAL LIABILITAS","",${escapeCsvCell(report.posisi_keuangan.total_liabilitas.toLocaleString('id-ID'))}\n\n`;

      csvContent += `"EKUITAS (MODAL)"\n`;
      report.posisi_keuangan.ekuitas.forEach((a) => {
        csvContent += `${escapeCsvCell(a.kode_akun)},${escapeCsvCell(a.nama_akun)},${escapeCsvCell((a.saldoAkhir || 0).toLocaleString('id-ID'))}\n`;
      });
      csvContent += `"Laba Periode Berjalan","",${escapeCsvCell(report.posisi_keuangan.laba_periode_berjalan.toLocaleString('id-ID'))}\n`;
      csvContent += `"TOTAL EKUITAS","",${escapeCsvCell(report.posisi_keuangan.total_ekuitas.toLocaleString('id-ID'))}\n`;
      csvContent += `"TOTAL PASIVA (UTANG + MODAL)","",${escapeCsvCell(report.posisi_keuangan.total_pasiva.toLocaleString('id-ID'))}\n`;
    } else {
      csvContent += `"CATATAN ATAS LAPORAN KEUANGAN (CALK)"\n`;
      csvContent += `"Dasar Penyusunan",${escapeCsvCell(report.calk.dasar_penyusunan)}\n`;
      csvContent += `"Kebijakan Aset",${escapeCsvCell(report.calk.kebijakan_aset)}\n`;
      csvContent += `"Kebijakan Pendapatan",${escapeCsvCell(report.calk.kebijakan_pendapatan)}\n`;
      csvContent += `"Total Kas & Bank",${escapeCsvCell(report.calk.ringkasan_kas.toLocaleString('id-ID'))}\n`;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan_${activeTab}_${organisasi?.nama_usaha || 'UMKM'}_${selectedMonth}_${selectedYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
            onClick={() => { window.location.href = '/login'; }}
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
          <p className="text-sm font-bold text-slate-800">Menyusun Laporan Keuangan...</p>
          <p className="text-xs text-slate-500 mt-1">Mengolah data SAK EMKM</p>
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
            <h2 className="text-lg font-bold text-slate-900">Akses Terbatas</h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Modul Laporan Keuangan resmi hanya dapat diakses oleh Pemilik (Owner) dan Manajer.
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

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Laporan Keuangan' }]}
    >
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm">
          <div>
            <div className="flex items-center gap-3">
              <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                <FileText className="w-7 h-7" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                    Laporan Keuangan SAK EMKM
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Standar IAI Resmi
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Laba Rugi, Posisi Keuangan (Neraca), dan Catatan atas Laporan Keuangan untuk <strong>{organisasi.nama_usaha}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs shadow-xs transition"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Unduh Spreadsheet (CSV)</span>
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / PDF Resmi</span>
            </button>
          </div>
        </div>

        {/* Period Filter & Report Navigation Tabs */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
            {/* Period Dropdowns */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500 font-semibold mr-1">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <span>Periode Laporan:</span>
              </div>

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

            {fetchingReport && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memperbarui laporan...</span>
              </div>
            )}
          </div>

          {/* 3 Core SAK EMKM Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto">
            {[
              { id: 'laba_rugi', label: '1. Laporan Laba Rugi', icon: TrendingUp },
              { id: 'posisi_keuangan', label: '2. Posisi Keuangan (Neraca)', icon: Scale },
              { id: 'calk', label: '3. Catatan Laporan Keuangan (CALK)', icon: BookOpen },
            ].map((tab) => {
              const isSelected = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as 'laba_rugi' | 'posisi_keuangan' | 'calk')}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* REPORT CONTENT AREA */}
        {reportError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-3">
            <span>{reportError}</span>
            <button
              type="button"
              onClick={() => loadReports(selectedMonth, selectedYear)}
              className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 transition shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        )}
        {report && (
          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/80 shadow-sm print:shadow-none print:border-none print:p-0 space-y-8">
            {/* Official Report Title for Screen & Print */}
            <div className="text-center pb-6 border-b border-slate-200 space-y-1">
              <h2 className="text-lg font-black tracking-tight text-slate-900 uppercase">
                {organisasi.nama_usaha}
              </h2>
              <h3 className="text-xl font-extrabold text-emerald-800 uppercase tracking-wide">
                {activeTab === 'laba_rugi' && 'Laporan Laba Rugi'}
                {activeTab === 'posisi_keuangan' && 'Laporan Posisi Keuangan (Neraca)'}
                {activeTab === 'calk' && 'Catatan atas Laporan Keuangan (CALK)'}
              </h3>
              <p className="text-xs text-slate-500">
                Untuk Periode yang Berakhir pada: <strong>{periodLabel}</strong> (Standar SAK EMKM)
              </p>
            </div>

            {/* TAB 1: LAPORAN LABA RUGI */}
            {activeTab === 'laba_rugi' && (
              <div className="space-y-6 max-w-4xl mx-auto">
                {user.role === 'Owner' && (
                  <div className="print:hidden">
                    <ProfitLossChart showReportLink={false} />
                  </div>
                )}
                {/* 1. Pendapatan */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider bg-slate-50 px-4 py-2 rounded-xl mb-3 border border-slate-200/70">
                    I. Pendapatan Usaha
                  </h4>
                  <div className="space-y-2 px-2 text-xs">
                    {report.laba_rugi.pendapatan.length === 0 ? (
                      <p className="text-slate-400 italic">Tidak ada transaksi pendapatan pada periode ini.</p>
                    ) : (
                      report.laba_rugi.pendapatan.map((item) => (
                        <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                          <span className="font-medium text-slate-700">
                            <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                            {item.nama_akun}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            Rp {(item.nilai || 0).toLocaleString('id-ID')},00
                          </span>
                        </div>
                      ))
                    )}
                    <div className="flex justify-between py-2 border-t-2 border-slate-200 font-bold text-slate-900 pt-2">
                      <span>Total Pendapatan Usaha</span>
                      <span className="font-mono text-emerald-700">
                        Rp {report.laba_rugi.total_pendapatan.toLocaleString('id-ID')},00
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. HPP */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider bg-slate-50 px-4 py-2 rounded-xl mb-3 border border-slate-200/70">
                    II. Beban Pokok Penjualan (HPP)
                  </h4>
                  <div className="space-y-2 px-2 text-xs">
                    {report.laba_rugi.hpp.length === 0 ? (
                      <p className="text-slate-400 italic">Tidak ada beban pokok pada periode ini.</p>
                    ) : (
                      report.laba_rugi.hpp.map((item) => (
                        <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                          <span className="font-medium text-slate-700">
                            <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                            {item.nama_akun}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            Rp {(item.nilai || 0).toLocaleString('id-ID')},00
                          </span>
                        </div>
                      ))
                    )}
                    <div className="flex justify-between py-2 border-t-2 border-slate-200 font-bold text-slate-900 pt-2">
                      <span>Total Beban Pokok Penjualan (HPP)</span>
                      <span className="font-mono text-rose-700">
                        Rp {report.laba_rugi.total_hpp.toLocaleString('id-ID')},00
                      </span>
                    </div>
                  </div>
                </div>

                {/* Laba Kotor Card */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex justify-between items-center text-sm font-extrabold text-slate-900">
                  <span>LABA KOTOR (Pendapatan - HPP)</span>
                  <span className="font-mono text-emerald-800">
                    Rp {report.laba_rugi.laba_kotor.toLocaleString('id-ID')},00
                  </span>
                </div>

                {/* 3. Beban Operasional */}
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider bg-slate-50 px-4 py-2 rounded-xl mb-3 border border-slate-200/70">
                    III. Beban Operasional
                  </h4>
                  <div className="space-y-2 px-2 text-xs">
                    {report.laba_rugi.beban_operasional.length === 0 ? (
                      <p className="text-slate-400 italic">Tidak ada beban operasional pada periode ini.</p>
                    ) : (
                      report.laba_rugi.beban_operasional.map((item) => (
                        <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                          <span className="font-medium text-slate-700">
                            <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                            {item.nama_akun}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            Rp {(item.nilai || 0).toLocaleString('id-ID')},00
                          </span>
                        </div>
                      ))
                    )}
                    <div className="flex justify-between py-2 border-t-2 border-slate-200 font-bold text-slate-900 pt-2">
                      <span>Total Beban Operasional</span>
                      <span className="font-mono text-rose-700">
                        Rp {report.laba_rugi.total_beban.toLocaleString('id-ID')},00
                      </span>
                    </div>
                  </div>
                </div>

                {/* LABA BERSIH HIGHLIGHT */}
                <div
                  className={`p-6 rounded-3xl border flex justify-between items-center text-base font-black ${
                    report.laba_rugi.laba_bersih >= 0
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div>
                    <span className="text-xs uppercase tracking-wider font-extrabold opacity-75">
                      Hasil Kinerja Periode
                    </span>
                    <h3 className="text-lg font-black tracking-tight">
                      {report.laba_rugi.laba_bersih >= 0 ? 'LABA BERSIH USAHA' : 'RUGI BERSIH USAHA'}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-mono font-extrabold">
                      Rp {report.laba_rugi.laba_bersih.toLocaleString('id-ID')},00
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LAPORAN POSISI KEUANGAN (NERACA) */}
            {activeTab === 'posisi_keuangan' && (
              <div className="space-y-6 max-w-5xl mx-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* LEFT: ASET (HARTA) */}
                  <div className="space-y-4">
                    <div className="bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-200 flex justify-between items-center">
                      <h4 className="text-xs font-extrabold text-emerald-900 uppercase tracking-wide">
                        Aset (Harta)
                      </h4>
                      <span className="text-[10px] font-bold text-emerald-700">Aktiva</span>
                    </div>

                    <div className="space-y-2 px-2 text-xs">
                      {report.posisi_keuangan.aset.map((item) => (
                        <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-700 font-medium">
                            <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                            {item.nama_akun}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            Rp {(item.saldoAkhir || 0).toLocaleString('id-ID')},00
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-100/70 border border-emerald-200 flex justify-between items-center text-xs font-black text-emerald-950">
                      <span>TOTAL ASET</span>
                      <span className="font-mono text-sm">
                        Rp {report.posisi_keuangan.total_aset.toLocaleString('id-ID')},00
                      </span>
                    </div>
                  </div>

                  {/* RIGHT: LIABILITAS & EKUITAS (PASIVA) */}
                  <div className="space-y-6">
                    {/* Liabilitas */}
                    <div className="space-y-3">
                      <div className="bg-amber-50 px-4 py-2 rounded-xl border border-amber-200 flex justify-between items-center">
                        <h4 className="text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                          Liabilitas (Utang & Kewajiban)
                        </h4>
                        <span className="text-[10px] font-bold text-amber-700">Kewajiban</span>
                      </div>

                      <div className="space-y-2 px-2 text-xs">
                        {report.posisi_keuangan.liabilitas.length === 0 ? (
                          <p className="text-slate-400 italic">Tidak ada kewajiban utang tercatat.</p>
                        ) : (
                          report.posisi_keuangan.liabilitas.map((item) => (
                            <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                              <span className="text-slate-700 font-medium">
                                <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                                {item.nama_akun}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                Rp {(item.saldoAkhir || 0).toLocaleString('id-ID')},00
                              </span>
                            </div>
                          ))
                        )}
                        <div className="flex justify-between py-1.5 border-t border-slate-200 font-bold text-xs text-slate-900">
                          <span>Total Liabilitas</span>
                          <span className="font-mono">
                            Rp {report.posisi_keuangan.total_liabilitas.toLocaleString('id-ID')},00
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Ekuitas */}
                    <div className="space-y-3">
                      <div className="bg-purple-50 px-4 py-2 rounded-xl border border-purple-200 flex justify-between items-center">
                        <h4 className="text-xs font-extrabold text-purple-900 uppercase tracking-wide">
                          Ekuitas (Modal Usaha)
                        </h4>
                        <span className="text-[10px] font-bold text-purple-700">Modal</span>
                      </div>

                      <div className="space-y-2 px-2 text-xs">
                        {report.posisi_keuangan.ekuitas.map((item) => (
                          <div key={item.id} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-700 font-medium">
                              <span className="font-mono text-slate-400 mr-2">{item.kode_akun}</span>
                              {item.nama_akun}
                            </span>
                            <span className="font-mono font-semibold text-slate-900">
                              Rp {(item.saldoAkhir || 0).toLocaleString('id-ID')},00
                            </span>
                          </div>
                        ))}

                        {/* Laba Bersih Periode Berjalan linking */}
                        <div className="flex justify-between py-1 border-b border-slate-100 text-emerald-800 font-semibold bg-emerald-50/50 px-1 rounded-md">
                          <span>+ Laba Bersih Periode Berjalan</span>
                          <span className="font-mono font-bold">
                            Rp {report.posisi_keuangan.laba_periode_berjalan.toLocaleString('id-ID')},00
                          </span>
                        </div>

                        <div className="flex justify-between py-1.5 border-t border-slate-200 font-bold text-xs text-slate-900">
                          <span>Total Ekuitas</span>
                          <span className="font-mono">
                            Rp {report.posisi_keuangan.total_ekuitas.toLocaleString('id-ID')},00
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* TOTAL PASIVA */}
                    <div className="p-4 rounded-2xl bg-slate-900 text-white flex justify-between items-center text-xs font-black">
                      <span>TOTAL PASIVA (LIABILITAS + EKUITAS)</span>
                      <span className="font-mono text-sm text-emerald-400">
                        Rp {report.posisi_keuangan.total_pasiva.toLocaleString('id-ID')},00
                      </span>
                    </div>
                  </div>
                </div>

                {/* Balance Verification Banner */}
                <div
                  className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-bold ${
                    report.posisi_keuangan.is_seimbang
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>
                      {report.posisi_keuangan.is_seimbang
                        ? 'Posisi Keuangan Seimbang Sempurna (Total Aset = Total Liabilitas + Ekuitas)'
                        : 'Peringatan: Terdapat selisih pada posisi keuangan pembukuan'}
                    </span>
                  </div>
                  <span className="font-mono">
                    Aset: Rp {report.posisi_keuangan.total_aset.toLocaleString('id-ID')} | Pasiva: Rp {report.posisi_keuangan.total_pasiva.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            )}

            {/* TAB 3: CATATAN ATAS LAPORAN KEUANGAN (CALK) */}
            {activeTab === 'calk' && (
              <div className="space-y-6 max-w-4xl mx-auto text-xs leading-relaxed text-slate-700">
                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-slate-900 border-b pb-1">
                    1. Informasi Umum Entitas
                  </h4>
                  <p>
                    <strong>{organisasi.nama_usaha}</strong> adalah usaha mikro, kecil, dan menengah (UMKM) yang bergerak dalam bidang usaha <strong>{organisasi.jenis_usaha}</strong>. Laporan keuangan ini disiapkan untuk menyajikan posisi keuangan dan kinerja usaha secara wajar dan transparan.
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-slate-900 border-b pb-1">
                    2. Dasar Penyusunan & Pernyataan Kepatuhan SAK EMKM
                  </h4>
                  <p>{report.calk.dasar_penyusunan}</p>
                  <p>
                    Laporan keuangan disusun dengan menggunakan asumsi kelangsungan usaha (<em>going concern</em>) dan diukur berdasarkan biaya historis (<em>historical cost</em>).
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-slate-900 border-b pb-1">
                    3. Kebijakan Akuntansi Signifikan
                  </h4>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong>Kas dan Setara Kas:</strong> {report.calk.kebijakan_aset}
                    </li>
                    <li>
                      <strong>Pengakuan Pendapatan:</strong> {report.calk.kebijakan_pendapatan}
                    </li>
                    <li>
                      <strong>Pengakuan Beban:</strong> Beban diakui pada saat terjadinya kewajiban atau saat kas dikeluarkan.
                    </li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-slate-900 border-b pb-1">
                    4. Rincian Saldo Kas & Transaksi Periode Berjalan
                  </h4>
                  <div className="grid grid-cols-2 gap-4 pt-1 font-semibold">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500 text-[11px]">Total Kas & Setara Kas (Likuid):</p>
                      <p className="text-base font-extrabold font-mono text-slate-900 mt-1">
                        Rp {report.calk.ringkasan_kas.toLocaleString('id-ID')},00
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500 text-[11px]">Aktivitas Transaksi Jurnal Periode Ini:</p>
                      <p className="text-base font-extrabold font-mono text-slate-900 mt-1">
                        {report.calk.total_transaksi_periode} Transaksi Tercatat
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Official Signature Lines for Print & Official Documents */}
            <div className="pt-12 border-t border-slate-200 grid grid-cols-2 text-center text-xs">
              <div className="space-y-16">
                <p className="font-semibold text-slate-500">Disusun oleh,</p>
                <div>
                  <p className="font-bold text-slate-900 underline">{user.nama_lengkap}</p>
                  <p className="text-[11px] text-slate-500">{user.role} - {organisasi.nama_usaha}</p>
                </div>
              </div>
              <div className="space-y-16">
                <p className="font-semibold text-slate-500">Mengetahui & Menyetujui,</p>
                <div>
                  <p className="font-bold text-slate-900 underline">{organisasi.nama_usaha}</p>
                  <p className="text-[11px] text-slate-500">Manajemen / Pimpinan Usaha</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
