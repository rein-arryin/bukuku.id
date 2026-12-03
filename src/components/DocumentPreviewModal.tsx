'use client';

import React from 'react';
import { X, Download, FileText } from 'lucide-react';

export interface PreviewDocTarget {
  url: string;
  nama_file: string;
  mime_type: string;
  jenis_dokumen?: string;
}

export default function DocumentPreviewModal({
  doc,
  onClose,
}: {
  doc: PreviewDocTarget | null;
  onClose: () => void;
}) {
  if (!doc) return null;

  const isPdf = doc.mime_type === 'application/pdf';
  const isImage = doc.mime_type.startsWith('image/');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-slate-900 truncate">{doc.nama_file}</h4>
              {doc.jenis_dokumen && (
                <p className="text-[11px] text-slate-500">{doc.jenis_dokumen}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={doc.url}
              download={doc.nama_file}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
              aria-label="Tutup preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center min-h-[420px]">
          {isPdf ? (
            <iframe
              src={doc.url}
              title={doc.nama_file}
              className="w-full h-[70vh] rounded-xl border border-slate-200 bg-white"
            />
          ) : isImage ? (
            <img
              src={doc.url}
              alt={doc.nama_file}
              className="max-w-full max-h-[70vh] object-contain rounded-xl shadow-sm bg-white"
            />
          ) : (
            <div className="text-center text-xs text-slate-500 p-8">
              Preview tidak tersedia untuk format ini. Silakan unduh file untuk membukanya.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
