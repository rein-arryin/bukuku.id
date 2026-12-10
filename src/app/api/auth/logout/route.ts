import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, isRequestSecure } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const response = NextResponse.json(
    { message: 'Logout berhasil.' },
    { status: 200 }
  );

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: isRequestSecure(req),
    expires: new Date(0),
    path: '/',
  });

  return response;
}
