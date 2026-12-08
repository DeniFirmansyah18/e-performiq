import { NextRequest } from 'next/server';
import { db } from '@/lib/db/client';
import { getAuthSession } from '@/lib/auth/getAuthSession';
import { getAuditLogs } from '@/lib/services/auditService';
import { ok, failFromError } from '@/lib/api/response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/v1/admin/audit-logs — log audit sistem (khusus SUPER_ADMIN / audit:read). */
export async function GET(req: NextRequest) {
  try {
    const session = await getAuthSession(req);
    const limitParam = Number(req.nextUrl.searchParams.get('limit') ?? '100');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 100;

    const items = await getAuditLogs(db, session, limit);
    return ok({ items });
  } catch (err) {
    return failFromError(err, 'Gagal memuat log audit.');
  }
}
