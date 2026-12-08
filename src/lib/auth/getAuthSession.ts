import { cookies, headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { verifySession, SESSION_COOKIE_NAME, SessionPayload } from '@/lib/auth/session';
import { AuthError } from '@/lib/auth/errors';
import { db } from '@/lib/db/client';
import type { UserRole } from '@/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifikasi status aktif & token_version pengguna terhadap database agar
 * penonaktifan akun, penurunan peran, dan reset sandi oleh SUPER_ADMIN
 * segera mencabut sesi JWT lama.
 */
async function validateLiveSession(sess: SessionPayload): Promise<SessionPayload> {
  if (!UUID_RE.test(sess.userId)) return sess;

  try {
    const res = (await db.execute(sql`
      SELECT is_active AS "isActive",
             role,
             employee_id AS "employeeId",
             token_version AS "tokenVersion"
        FROM users
       WHERE id = ${sess.userId}::uuid
       LIMIT 1
    `)) as unknown as {
      rows: Array<{
        isActive: boolean;
        role: UserRole;
        employeeId: string | null;
        tokenVersion: number | null;
      }>;
    };

    const row = res?.rows?.[0];
    if (!row) {
      if (sess.tokenVersion !== undefined) {
        throw new AuthError('Sesi tidak valid atau akun tidak ditemukan.');
      }
      return sess;
    }

    if (!row.isActive) {
      throw new AuthError('Akun pengguna telah dinonaktifkan. Hubungi administrator.');
    }

    if (sess.tokenVersion !== undefined) {
      const currentVersion = Number(row.tokenVersion ?? 1);
      if (currentVersion !== sess.tokenVersion) {
        throw new AuthError('Sesi telah berakhir atau dicabut. Silakan login kembali.');
      }
      return {
        ...sess,
        role: row.role,
        employeeId: row.employeeId ?? null,
        tokenVersion: currentVersion,
      };
    }

    return sess;
  } catch (err) {
    if (err instanceof AuthError) throw err;
    return sess;
  }
}

export async function getAuthSession(req?: Request | NextRequest): Promise<SessionPayload> {
  let verified: SessionPayload | null = null;

  // 1. If req is passed, check req cookies and headers directly
  if (req) {
    if ('cookies' in req && typeof (req as NextRequest).cookies?.get === 'function') {
      const token = (req as NextRequest).cookies.get(SESSION_COOKIE_NAME)?.value;
      if (token) {
        const sess = await verifySession(token);
        if (sess) verified = sess;
      }
    }

    if (!verified) {
      const cookieHeader = req.headers.get('cookie');
      if (cookieHeader) {
        const match = cookieHeader.match(new RegExp(`(?:^|; )${SESSION_COOKIE_NAME}=([^;]*)`));
        if (match && match[1]) {
          const sess = await verifySession(decodeURIComponent(match[1]));
          if (sess) verified = sess;
        }
      }
    }

    if (!verified) {
      const authHeader = req.headers.get('authorization');
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const sess = await verifySession(authHeader.substring(7));
        if (sess) verified = sess;
      }
    }
  }

  // 2. Next.js AsyncLocalStorage cookies()
  if (!verified) {
    try {
      const cookieStore = cookies();
      const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (token) {
        const sess = await verifySession(token);
        if (sess) verified = sess;
      }
    } catch {
      // cookies() context not available
    }
  }

  // 3. Next.js AsyncLocalStorage headers()
  if (!verified) {
    try {
      const authHeader = headers().get('authorization');
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const sess = await verifySession(authHeader.substring(7));
        if (sess) verified = sess;
      }
    } catch {
      // headers() context not available
    }
  }

  if (!verified) {
    throw new AuthError('Sesi tidak valid atau telah berakhir. Silakan login kembali.');
  }

  return validateLiveSession(verified);
}
