'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  X,
  ChevronDown,
  MessageCircle,
  Mail,
  ExternalLink,
  Clock,
} from 'lucide-react';

const QUICK_FAQS = [
  {
    q: 'Bagaimana cara melihat grafik laba rugi harian, mingguan, atau bulanan?',
    a: 'Masuk dengan akun Pemilik (Owner) untuk melihat grafik Laba Rugi periodik di Ringkasan Usaha atau pada menu Laporan Keuangan.',
  },
  {
    q: 'Kenapa transaksi belum muncul di Laporan Laba Rugi?',
    a: 'Laporan keuangan SAK EMKM hanya menghitung jurnal yang sudah berstatus Posted. Pastikan transaksi pembelian sudah divalidasi dan diposting.',
  },
  {
    q: 'Bagaimana cara menambah akun Kasir atau Manajer?',
    a: 'Pemilik (Owner) dapat membuka menu Kelola Karyawan di sidebar untuk menambah, mengubah peran, atau menonaktifkan akun tim.',
  },
];

const WHATSAPP_URL = `https://wa.me/6281234567890?text=${encodeURIComponent(
  'Halo Tim BukuKu.id, saya membutuhkan bantuan terkait akun/pembukuan saya.'
)}`;

export default function SupportHelpModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                QnA &amp; Hubungi Kami
              </h3>
              <p className="text-[11px] text-slate-500">
                Pusat bantuan cepat &amp; kontak dukungan BukuKu.id
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600"
            aria-label="Tutup bantuan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* QnA */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Pertanyaan Umum (QnA)
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl px-4">
            {QUICK_FAQS.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={idx} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <span className="text-xs font-bold text-slate-800">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-emerald-600' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hubungi Kami */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Hubungi Tim Dukungan
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 flex-shrink-0" />
                <div>
                  <div className="text-xs font-bold">WhatsApp</div>
                  <div className="text-[10px] text-emerald-100">+62 812-3456-7890</div>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>

            <a
              href={`mailto:support@bukuku.id?subject=${encodeURIComponent('Bantuan BukuKu.id')}`}
              className="flex items-center justify-between gap-2 p-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-800 transition"
            >
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <div>
                  <div className="text-xs font-bold">Email Dukungan</div>
                  <div className="text-[10px] text-slate-500">support@bukuku.id</div>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            <span>Senin – Jum&apos;at, 08.00 – 17.00 WIB</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
