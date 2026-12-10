'use client';

import { useState } from 'react';
import {
  HelpCircle,
  ChevronDown,
  MessageCircle,
  Mail,
  ExternalLink,
} from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Apakah BukuKu.id bisa digunakan untuk semua jenis UMKM?',
    answer:
      'Ya. BukuKu.id sudah dilengkapi template Daftar Akun (COA) otomatis untuk 3 kategori usaha utama di Indonesia: Usaha Jasa, Usaha Dagang, dan Usaha Manufaktur.',
  },
  {
    question: 'Apa perbedaan peran Pemilik (Owner), Manajer, dan Kasir / Staf?',
    answer:
      'Pemilik (Owner) memiliki akses penuh termasuk pengelolaan karyawan, grafik laba rugi, dan unduh laporan keuangan. Manajer dapat memantau performa usaha, validasi transaksi, dan melihat laporan. Kasir / Staf fokus pada pencatatan transaksi harian secara real-time.',
  },
  {
    question: 'Apakah laporan keuangan sudah sesuai standar SAK EMKM?',
    answer:
      'Ya. Laporan Laba Rugi, Laporan Posisi Keuangan (Neraca), dan Catatan atas Laporan Keuangan (CALK) disusun mengikuti standar SAK EMKM dari Ikatan Akuntan Indonesia (IAI) dan dapat diunduh ke CSV atau dicetak ke PDF.',
  },
  {
    question: 'Bagaimana cara memantau laba rugi harian, mingguan, atau bulanan?',
    answer:
      'Akun Pemilik (Owner) dapat melihat grafik Laba Rugi periodik (Harian, Mingguan, dan Bulanan) langsung di ringkasan dashboard maupun pada menu Laporan Keuangan.',
  },
  {
    question: 'Bagaimana jika saya butuh bantuan atau ingin konsultasi penggunaan?',
    answer:
      "Tim dukungan BukuKu.id siap membantu Anda melalui WhatsApp maupun Email pada jam operasional Senin–Jum'at pukul 08.00–17.00 WIB.",
  },
];

const WHATSAPP_NUMBER = '6281234567890';
const WHATSAPP_MESSAGE = encodeURIComponent(
  'Halo Tim BukuKu.id, saya ingin bertanya mengenai penggunaan aplikasi pembukuan BukuKu.id.'
);
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${WHATSAPP_MESSAGE}`;
const SUPPORT_EMAIL = 'support@bukuku.id';

export default function FaqContactSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="qna" className="mt-24 sm:mt-28 space-y-6 scroll-mt-24">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* QnA / FAQ Column */}
        <div className="lg:col-span-7 h-full flex flex-col bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                Q&amp;A
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                Pertanyaan yang Sering Diajukan
              </p>
            </div>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={idx} className="py-2 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left py-2 group"
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm font-bold text-slate-800 group-hover:text-emerald-700 transition">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-emerald-600' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed pr-6">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hubungi Kami Column */}
        <div
          id="hubungi-kami"
          className="lg:col-span-5 h-full flex flex-col bg-gradient-to-br from-emerald-800 to-teal-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg relative overflow-hidden scroll-mt-24"
        >
          <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-44 h-44 bg-emerald-400/20 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 h-full flex flex-col justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-emerald-200">
                Hubungi Kami
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-3">
                Butuh Bantuan Langsung?
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100 mt-1.5 leading-relaxed">
                Tim support BukuKu.id siap membantu kendala akun, pengaturan usaha, atau pertanyaan seputar laporan keuangan Anda.
              </p>
            </div>

            <div className="space-y-3">
              {/* WhatsApp */}
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white text-slate-900 hover:bg-emerald-50 transition shadow-md group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      Chat via WhatsApp
                    </div>
                    <div className="text-[11px] text-slate-500">
                      +62 812-3456-7890 (Respon Cepat)
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
              </a>

              {/* Email */}
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Bantuan BukuKu.id')}`}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 text-white transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 text-emerald-200 flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Email Dukungan</div>
                    <div className="text-[11px] text-emerald-100">{SUPPORT_EMAIL}</div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-emerald-200 group-hover:translate-x-0.5 transition-transform" />
              </a>
            </div>

            <div className="pt-3 border-t border-white/15 flex items-center gap-2 text-xs text-emerald-100">
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center" aria-hidden="true">
                <span className="live-dot-pulse h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.95)]" />
              </span>
              <span>Layanan Aktif: Senin – Jum&apos;at, 08.00 – 17.00 WIB</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
