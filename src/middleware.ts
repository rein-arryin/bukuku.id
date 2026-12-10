import { NextRequest, NextResponse } from 'next/server';
import { verifyTenantToken, SESSION_COOKIE_NAME } from './lib/jwt';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  const isAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register');
  const isDashboardPage = pathname.startsWith('/dashboard');

  let session = null;
  if (sessionCookie) {
    session = await verifyTenantToken(sessionCookie);
  }

  // 1. If trying to access dashboard without valid session -> redirect to login
  if (isDashboardPage && (!session || !session.id_organisasi)) {
    const url = new URL('/login', request.url);
    url.searchParams.set('redirect', pathname);
    return NextResponse.redirect(url);
  }

  // 2. If logged in and trying to access login or register -> redirect to dashboard
  if (isAuthPage && session && session.id_organisasi) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // 3. Role-based route guard
  if (isDashboardPage && session) {
    const managerOrOwnerRoutes = [
      '/dashboard/coa',
      '/dashboard/validasi',
      '/dashboard/jurnal-pembelian',
      '/dashboard/posting-jurnal',
      '/dashboard/buku-besar',
      '/dashboard/laporan',
      '/dashboard/audit-trail',
      '/dashboard/beban',
    ];
    if (session.role === 'Staff' && managerOrOwnerRoutes.some((r) => pathname.startsWith(r))) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    if (session.role !== 'Owner' && pathname.startsWith('/dashboard/karyawan')) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/login', '/register'],
};
