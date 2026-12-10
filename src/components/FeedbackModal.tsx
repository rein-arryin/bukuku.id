'use client';

import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export type FeedbackModalType = 'success' | 'error' | 'warning';

export interface FeedbackModalDetail {
  label: string;
  value: string;
}

interface FeedbackModalProps {
  open: boolean;
  type: FeedbackModalType;
  title: string;
  message: string;
  details?: FeedbackModalDetail[];
  closeLabel?: string;
  onClose: () => void;
}

export default function FeedbackModal({
  open,
  type,
  title,
  message,
  details,
  closeLabel = 'Mengerti',
  onClose,
}: FeedbackModalProps) {
  const titleId = useId();
  const isSuccess = type === 'success';
  const colorStyles = {
    success: {
      icon: 'bg-emerald-50 text-emerald-600',
      button: 'bg-emerald-600 hover:bg-emerald-700',
    },
    error: {
      icon: 'bg-rose-50 text-rose-600',
      button: 'bg-rose-600 hover:bg-rose-700',
    },
    warning: {
      icon: 'bg-amber-50 text-amber-600',
      button: 'bg-amber-500 hover:bg-amber-600',
    },
  }[type];

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div
            className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl ${colorStyles.icon}`}
          >
            {isSuccess ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <AlertCircle className="h-6 w-6" />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup popup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <h3 id={titleId} className="text-lg font-extrabold tracking-tight text-slate-900">
            {title}
          </h3>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">
            {message}
          </p>
        </div>

        {details && details.length > 0 && (
          <dl className="mt-4 space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs">
            {details.map((detail) => (
              <div key={detail.label} className="flex items-start justify-between gap-3">
                <dt className="font-semibold text-slate-500">{detail.label}</dt>
                <dd className="text-right font-bold text-slate-800">{detail.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <button
          type="button"
          onClick={onClose}
          className={`mt-5 w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white transition ${colorStyles.button}`}
        >
          {closeLabel}
        </button>
      </div>
    </div>,
    document.body
  );
}
