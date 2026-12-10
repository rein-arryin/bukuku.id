import * as bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { TenantSessionPayload, UserRole } from './types';
import { verifyTenantToken, SESSION_COOKIE_NAME, signTenantToken, isRequestSecure } from './jwt';

export { verifyTenantToken, SESSION_COOKIE_NAME, signTenantToken, isRequestSecure };

/**
 * Hash a plain text password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

/**
 * Verify a plain text password against a bcrypt hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Retrieve the current tenant session in Server Components / API handlers
 */
export async function getCurrentSession(req?: NextRequest): Promise<TenantSessionPayload | null> {
  let token: string | undefined;

  // 1. Try reading from NextRequest cookies directly (most reliable in Route Handlers)
  if (req && 'cookies' in req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  }

  // 2. Fallback to next/headers cookies()
  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      // cookies() might throw if called outside request context
    }
  }

  if (!token) return null;
  return verifyTenantToken(token);
}

/**
 * Helper to ensure a route or action has an active session and organization ID
 */
export async function requireTenantSession(req?: NextRequest): Promise<TenantSessionPayload> {
  const session = await getCurrentSession(req);
  if (!session || !session.id_organisasi) {
    throw new Error('UNAUTHORIZED: No active tenant session found.');
  }
  return session;
}

/**
 * Check if session meets minimum role authorization
 */
export function hasRole(sessionRole: UserRole, allowedRoles: UserRole[]): boolean {
  return allowedRoles.includes(sessionRole);
}
