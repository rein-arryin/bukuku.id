'use client';

import React from 'react';
import { FileEdit, ClipboardCheck, BookOpenCheck, CheckCircle2, XCircle, Clock, Loader2 } from 'lucide-react';

export type RoadmapStepState = 'Selesai' | 'Sedang Diproses' | 'Menunggu' | 'Ditolak atau Perlu Perbaikan';

interface TransactionRoadmapProps {
  statusTransaksi?: string;
  hasJournal?: boolean;
  journalStatus?: string;
  activeStage?: 1 | 2 | 3 | 4;
}

export function computeRoadmapStates(
  statusTransaksi?: string,
  hasJournal?: boolean,
  journalStatus?: string
): Array<{ step: number; title: string; subtitle: string; state: RoadmapStepState }> {
  const status = statusTransaksi || 'Menunggu Validasi';

  if (status === 'Ditolak' || status === 'Dikembalikan untuk Perbaikan') {
    return [
      { step: 1, title: 'Input Transaksi', subtitle: 'Kasir mengajukan pembelian', state: 'Selesai' },
      { step: 2, title: 'Validasi Transaksi', subtitle: status, state: 'Ditolak atau Perlu Perbaikan' },
      { step: 3, title: 'Jurnal Otomatis', subtitle: 'Menunggu persetujuan', state: 'Menunggu' },
      { step: 4, title: 'Posting Jurnal', subtitle: 'Menunggu jurnal disetujui', state: 'Menunggu' },
    ];
  }

  if (status === 'Draft') {
    return [
      { step: 1, title: 'Input Transaksi', subtitle: 'Draft sedang disusun', state: 'Sedang Diproses' },
      { step: 2, title: 'Validasi Transaksi', subtitle: 'Menunggu pengajuan', state: 'Menunggu' },
      { step: 3, title: 'Jurnal Otomatis', subtitle: 'Menunggu validasi', state: 'Menunggu' },
      { step: 4, title: 'Posting Jurnal', subtitle: 'Menunggu jurnal', state: 'Menunggu' },
    ];
  }

  if (status === 'Menunggu Validasi') {
    return [
      { step: 1, title: 'Input Transaksi', subtitle: 'Diajukan oleh kasir', state: 'Selesai' },
      { step: 2, title: 'Validasi Transaksi', subtitle: 'Pemeriksaan sistem & manajer', state: 'Sedang Diproses' },
      { step: 3, title: 'Jurnal Otomatis', subtitle: 'Menunggu persetujuan', state: 'Menunggu' },
      { step: 4, title: 'Posting Jurnal', subtitle: 'Menunggu posting', state: 'Menunggu' },
    ];
  }

  if (status === 'Disetujui' && journalStatus !== 'Posted') {
    return [
      { step: 1, title: 'Input Transaksi', subtitle: 'Data lengkap & valid', state: 'Selesai' },
      { step: 2, title: 'Validasi Transaksi', subtitle: 'Disetujui manajer/pemilik', state: 'Selesai' },
      {
        step: 3,
        title: 'Jurnal Otomatis',
        subtitle: hasJournal ? 'Jurnal Draft terbentuk' : 'Membentuk jurnal',
        state: hasJournal ? 'Selesai' : 'Sedang Diproses',
      },
      { step: 4, title: 'Posting Jurnal', subtitle: 'Siap diposting ke Buku Besar', state: 'Sedang Diproses' },
    ];
  }

  // Diposting / Posted
  return [
    { step: 1, title: 'Input Transaksi', subtitle: 'Data lengkap & valid', state: 'Selesai' },
    { step: 2, title: 'Validasi Transaksi', subtitle: 'Disetujui', state: 'Selesai' },
    { step: 3, title: 'Jurnal Otomatis', subtitle: 'Terbentuk sesuai aturan', state: 'Selesai' },
    { step: 4, title: 'Posting Jurnal', subtitle: 'Posted ke Buku Besar', state: 'Selesai' },
  ];
}

export default function TransactionRoadmap({
  statusTransaksi,
  hasJournal,
  journalStatus,
}: TransactionRoadmapProps) {
  const steps = computeRoadmapStates(statusTransaksi, hasJournal, journalStatus);
  const icons = [FileEdit, ClipboardCheck, BookOpenCheck, CheckCircle2];

  const stateBadge = (state: RoadmapStepState) => {
    switch (state) {
      case 'Selesai':
        return {
          card: 'border-emerald-200 bg-emerald-50/70',
          iconWrap: 'bg-emerald-600 text-white',
          pill: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          StateIcon: CheckCircle2,
        };
      case 'Sedang Diproses':
        return {
          card: 'border-blue-200 bg-blue-50/70',
          iconWrap: 'bg-blue-600 text-white',
          pill: 'bg-blue-100 text-blue-800 border-blue-200',
          StateIcon: Loader2,
        };
      case 'Ditolak atau Perlu Perbaikan':
        return {
          card: 'border-rose-200 bg-rose-50/70',
          iconWrap: 'bg-rose-600 text-white',
          pill: 'bg-rose-100 text-rose-800 border-rose-200',
          StateIcon: XCircle,
        };
      default:
        return {
          card: 'border-amber-200/80 bg-amber-50/40',
          iconWrap: 'bg-slate-200 text-slate-600',
          pill: 'bg-amber-100 text-amber-800 border-amber-200',
          StateIcon: Clock,
        };
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Roadmap Alur Transaksi Pembelian</h2>
          <p className="text-[11px] text-slate-500">
            Visualisasi tahapan dari pengajuan kasir hingga posting ke Buku Besar & Laporan Keuangan
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Hijau: Selesai</span>
          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">Biru: Sedang Diproses</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">Kuning: Menunggu</span>
          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">Merah: Ditolak / Perbaikan</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {steps.map((s, idx) => {
          const Icon = icons[idx];
          const ui = stateBadge(s.state);
          const StateIcon = ui.StateIcon;
          return (
            <div key={s.step} className={`rounded-2xl p-4 border transition ${ui.card}`}>
              <div className="flex items-start justify-between gap-2">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${ui.iconWrap}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${ui.pill}`}>
                  <StateIcon className={`w-3 h-3 ${s.state === 'Sedang Diproses' ? 'animate-spin' : ''}`} />
                  {s.state}
                </span>
              </div>
              <div className="mt-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tahap {s.step}
                </p>
                <p className="text-xs font-extrabold text-slate-900 mt-0.5">{s.title}</p>
                <p className="text-[11px] text-slate-600 mt-0.5">{s.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
