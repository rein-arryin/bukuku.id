import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'BukuKu.id - Aplikasi Pembukuan & Kasir UMKM Praktis',
  description: 'Solusi pembukuan, pencatatan kasir, dan laporan keuangan modern yang mudah digunakan untuk UMKM Indonesia.',
  icons: {
    icon: '/images/bukuku-favicon.png',
    shortcut: '/images/bukuku-favicon.png',
    apple: '/images/bukuku-favicon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className={`${plusJakartaSans.className} min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900`}>
        {children}
      </body>
    </html>
  );
}
