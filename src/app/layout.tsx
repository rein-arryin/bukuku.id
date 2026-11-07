import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BukuKu.id - Aplikasi Pembukuan & Kasir UMKM Praktis',
  description: 'Solusi pembukuan, pencatatan kasir, dan laporan keuangan modern yang mudah digunakan untuk UMKM Indonesia.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
        {children}
      </body>
    </html>
  );
}
