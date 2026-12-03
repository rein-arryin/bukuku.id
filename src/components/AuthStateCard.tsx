'use client';

import React from 'react';
import { AlertCircle, ShieldAlert } from 'lucide-react';

export function LoadingScreen({ title = 'Memuat Halaman...' }: { title?: string }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="text-center bg-white p-8 rounded-3xl border border-slate-200/80 shadow-sm max-w-sm w-full mx-4">
        <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-bold text-slate-800">{title}</p>
        <p className="text-xs text-slate-500 mt-1">Memverifikasi hak akses & data usaha</p>
      </div>
    </div>
  );
}

export function AuthErrorScreen({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Sesi Login Terkendala</h2>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{message}</p>
        </div>
        <div className="pt-2 flex flex-col gap-2">
          <button
            onClick={async () => {
              await fetch('/api/auth/logout', { method: 'POST' });
              window.location.href = '/login';
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition"
          >
            Masuk Kembali
          </button>
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    </div>
  );
}

export function AccessDeniedScreen({ role }: { role: string }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-xl max-w-md w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Akses Dibatasi (RBAC)</h2>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Akun dengan peran <strong>{role}</strong> tidak memiliki izin untuk membuka halaman ini.
          </p>
        </div>
        <button
          onClick={() => {
            window.location.href = '/dashboard';
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition"
        >
          Kembali ke Ringkasan Usaha
        </button>
      </div>
    </div>
  );
}
