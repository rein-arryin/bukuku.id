import { SignJWT, jwtVerify } from 'jose';
import { TenantSessionPayload } from './types';

export const SESSION_COOKIE_NAME = 'umkm_tenant_session';

function getEncodedKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET environment variable must be set and at least 32 characters long.');
  }
  return new TextEncoder().encode(secret);
}

/**
 * Determine if cookie should have secure attribute
 * Defaults to false on localhost / HTTP to prevent browsers from dropping cookies
 */
export function isRequestSecure(req: { headers: { get: (name: string) => string | null } }): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  const proto = req.headers.get('x-forwarded-proto');
  return proto === 'https';
}

/**
 * Generate a signed JWT token containing tenant context & user role
 */
export async function signTenantToken(payload: Omit<TenantSessionPayload, 'iat' | 'exp'>): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getEncodedKey());
}

/**
 * Verify and decode a JWT session token (Edge Runtime & Node Runtime compatible)
 */
export async function verifyTenantToken(token: string): Promise<TenantSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getEncodedKey(), {
      algorithms: ['HS256'],
    });
    return payload as unknown as TenantSessionPayload;
  } catch {
    return null;
  }
}
