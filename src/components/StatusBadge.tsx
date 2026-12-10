'use client';

import React from 'react';

export function StatusBadge({ status, size = 'sm' }: { status: string; size?: 'xs' | 'sm' }) {
  const normalized = status.trim();

  let style = 'bg-slate-100 text-slate-700 border-slate-200';

  if (
    [
      'Valid',
      'Disetujui',
      'Posted',
      'Diposting',
      'Seimbang',
      'SEIMBANG',
      'VALID',
      'Selesai',
      'Terbuka',
      'Aktif',
      'Lunas',
    ].includes(normalized)
  ) {
    style = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (
    [
      'Draft',
      'Menunggu Validasi',
      'Menunggu',
      'Dikembalikan untuk Perbaikan',
      'Perlu Perbaikan',
      'Sebagian',
    ].includes(normalized)
  ) {
    style = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (
    [
      'Invalid',
      'INVALID',
      'Ditolak',
      'Tidak Seimbang',
      'TIDAK SEIMBANG',
      'Ditutup',
      'Nonaktif',
      'Belum Lunas',
    ].includes(normalized)
  ) {
    style = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (['Sedang Diproses'].includes(normalized)) {
    style = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }

  const padding = size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]';

  return (
    <span className={`inline-flex items-center rounded-full font-bold border whitespace-nowrap ${padding} ${style}`}>
      {status}
    </span>
  );
}
