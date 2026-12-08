import { NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { getAuthSession } from '@/lib/auth/getAuthSession';
import { AuthError } from '@/lib/auth/errors';
import { ok, problem } from '@/lib/api/response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/v1/auth/me — "whoami".
// Pola whoami: pengunjung anonim (tanpa sesi) mengembalikan 200 { user: null }
// alih-alih 401, agar halaman publik (mis. /careers) tidak memicu error konsol.
export async function GET(req: NextRequest) {
  try {
    let session;
    try {
      session = await getAuthSession(req);
    } catch (e) {
      if (e instanceof AuthError) return ok({ user: null });
      throw e;
    }

    const result = await db.execute(sql`
      SELECT u.id, u.employee_id as "employeeId", u.email, u.role, u.is_active as "isActive",
             e.full_name as "name", e.employee_code as "employeeCode", COALESCE(e.photo_url, e.avatar_url) as "avatarUrl",
             e.status as "status", e.join_date as "joinDate",
             d.department_name as "department", jp.position_title as "position"
        FROM users u
        LEFT JOIN employees e ON e.id = u.employee_id
        LEFT JOIN departments d ON d.id = e.department_id
        LEFT JOIN job_positions jp ON jp.id = e.position_id
       WHERE u.id = ${session.userId}::uuid
         AND u.is_active = TRUE
    `);

    const user = result.rows[0] as any;
    if (!user) {
      return ok({ user: null });
    }

    return ok({
      user: {
        id: user.id,
        employee_id: user.employeeId,
        email: user.email,
        name: user.name ?? 'User',
        role: user.role,
        department: user.department ?? 'Corporate',
        position: user.position ?? user.role,
        avatar_url: user.avatarUrl,
        status: user.status ?? null,
        join_date: user.joinDate ? new Date(user.joinDate).toISOString() : null,
      },
    });
  } catch (err) {
    return problem(err, '/api/v1/auth/me');
  }
}
