import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NextRequest } from 'next/server';
import type { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { createTestDb } from '../setup';
import { runSeed, DEMO_PASSWORD } from '@/lib/db/seed';
import type { Db } from '@/lib/db/client';
import { db } from '@/lib/db/client';
import { signSession, SESSION_COOKIE_NAME } from '@/lib/auth/session';
import { can } from '@/lib/auth/rbac';
import { POST as login } from '@/app/api/v1/auth/login/route';
import { GET as me } from '@/app/api/v1/auth/me/route';
import { GET as listUsers, POST as createUser } from '@/app/api/v1/admin/users/route';
import { PATCH as patchUser } from '@/app/api/v1/admin/users/[id]/route';
import { GET as listAuditLogs } from '@/app/api/v1/admin/audit-logs/route';

const ADMIN_USER = 'e0000000-0000-4000-8000-000000000006';
const HR_USER = 'e0000000-0000-4000-8000-000000000002';

const mkReq = (path: string, method: string, cookie?: string, body?: unknown) =>
  new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: new Headers({
      ...(cookie ? { cookie } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    }),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

describe('Keamanan & Stabilitas Fitur SUPER_ADMIN', () => {
  let client: PGlite;
  let adminCookie = '';
  let hrCookie = '';

  beforeAll(async () => {
    ({ client } = await createTestDb());
    await runSeed(client);
    const testDb = drizzle(client) as unknown as Db;
    (db as any).execute = (q: any) => testDb.execute(q);

    adminCookie = `${SESSION_COOKIE_NAME}=${await signSession({
      userId: ADMIN_USER,
      employeeId: null,
      role: 'SUPER_ADMIN',
      email: 'admin@eperformiq.co.id',
      tokenVersion: 1,
    })}`;
    hrCookie = `${SESSION_COOKIE_NAME}=${await signSession({
      userId: HR_USER,
      employeeId: null,
      role: 'HR_MANAGER',
      email: 'siti.nurhaliza@eperformiq.co.id',
      tokenVersion: 1,
    })}`;
  }, 60000);

  afterAll(async () => {
    await client.close();
  });

  it('PATCH /api/v1/admin/users/[id] menolak ID non-UUID dengan 4xx (bukan 500)', async () => {
    const res = await patchUser(
      mkReq('/api/v1/admin/users/bukan-uuid', 'PATCH', adminCookie, { isActive: false }),
      { params: { id: 'bukan-uuid' } }
    );
    expect(res.status).toBe(422);
  });

  it('PATCH /api/v1/admin/users/[id] menolak employeeId yang tidak ada dengan 422 (bukan 500)', async () => {
    const res = await patchUser(
      mkReq(`/api/v1/admin/users/${HR_USER}`, 'PATCH', adminCookie, {
        employeeId: '99999999-9999-4999-8999-999999999999',
      }),
      { params: { id: HR_USER } }
    );
    expect(res.status).toBe(422);
  });

  it('GET /api/v1/admin/users menyertakan daftar karyawan untuk penautan di UI', async () => {
    const res = await listUsers(mkReq('/api/v1/admin/users', 'GET', adminCookie));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.data.employees)).toBe(true);
    expect(json.data.employees.length).toBeGreaterThan(0);
  });

  it('POST dan PATCH akun mencatat jejak ke audit_logs tanpa membocorkan sandi', async () => {
    const createdRes = await createUser(
      mkReq('/api/v1/admin/users', 'POST', adminCookie, {
        email: 'audit.target@eperformiq.co.id',
        role: 'EMPLOYEE',
        password: 'PasswordRahasia123',
      })
    );
    expect(createdRes.status).toBe(200);
    const createdJson = await createdRes.json();
    const targetId = createdJson.data.user.id as string;

    const patchRes = await patchUser(
      mkReq(`/api/v1/admin/users/${targetId}`, 'PATCH', adminCookie, {
        role: 'PEOPLE_MANAGER',
        password: 'PasswordBaru456',
      }),
      { params: { id: targetId } }
    );
    expect(patchRes.status).toBe(200);

    const logsRes = await listAuditLogs(mkReq('/api/v1/admin/audit-logs?limit=20', 'GET', adminCookie));
    expect(logsRes.status).toBe(200);
    const logsJson = await logsRes.json();
    const items = logsJson.data.items as Array<Record<string, any>>;

    const createLog = items.find((i) => i.entity_name === 'users' && i.action_type === 'CREATE' && i.record_id === targetId);
    const updateLog = items.find((i) => i.entity_name === 'users' && i.action_type === 'UPDATE' && i.record_id === targetId);
    expect(createLog).toBeDefined();
    expect(updateLog).toBeDefined();
    expect(JSON.stringify(createLog)).not.toContain('PasswordRahasia123');
    expect(JSON.stringify(updateLog)).not.toContain('PasswordBaru456');

    // Non-SUPER_ADMIN ditolak mengakses /api/v1/admin/audit-logs
    const denied = await listAuditLogs(mkReq('/api/v1/admin/audit-logs', 'GET', hrCookie));
    expect(denied.status).toBe(403);
  });

  it('penonaktifan akun dan perubahan peran langsung mencabut sesi JWT aktif', async () => {
    // Login sebagai Budi untuk memperoleh token nyata (berisi tokenVersion)
    const loginRes = await login(
      mkReq('/api/v1/auth/login', 'POST', undefined, {
        email: 'budi.pratama@eperformiq.co.id',
        password: DEMO_PASSWORD,
      })
    );
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json();
    const budiId = loginJson.data.user.id as string;
    const budiCookie = `${SESSION_COOKIE_NAME}=${loginJson.data.access_token}`;

    // Sebelum dicabut: /auth/me mengembalikan user
    const meBefore = await me(mkReq('/api/v1/auth/me', 'GET', budiCookie));
    expect((await meBefore.json()).data.user?.id).toBe(budiId);

    // SUPER_ADMIN menonaktifkan akun Budi
    const deactivateRes = await patchUser(
      mkReq(`/api/v1/admin/users/${budiId}`, 'PATCH', adminCookie, { isActive: false }),
      { params: { id: budiId } }
    );
    expect(deactivateRes.status).toBe(200);

    // Token lama Budi langsung ditolak oleh /auth/me (user: null)
    const meAfterDeactivate = await me(mkReq('/api/v1/auth/me', 'GET', budiCookie));
    expect((await meAfterDeactivate.json()).data.user).toBeNull();

    // Aktifkan kembali & login ulang, lalu ubah peran -> sesi sebelum ubah peran juga langsung dicabut
    await patchUser(
      mkReq(`/api/v1/admin/users/${budiId}`, 'PATCH', adminCookie, { isActive: true }),
      { params: { id: budiId } }
    );
    const relogin = await login(
      mkReq('/api/v1/auth/login', 'POST', undefined, {
        email: 'budi.pratama@eperformiq.co.id',
        password: DEMO_PASSWORD,
      })
    );
    const freshCookie = `${SESSION_COOKIE_NAME}=${(await relogin.json()).data.access_token}`;

    await patchUser(
      mkReq(`/api/v1/admin/users/${budiId}`, 'PATCH', adminCookie, { role: 'PEOPLE_MANAGER' }),
      { params: { id: budiId } }
    );
    const meAfterRoleChange = await me(mkReq('/api/v1/auth/me', 'GET', freshCookie));
    expect((await meAfterRoleChange.json()).data.user).toBeNull();
  });

  it('AuthContext client tidak menyimpan password hardcoded maupun loginAs/switchRole', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/lib/context/AuthContext.tsx'), 'utf8');
    expect(src).not.toContain('enterprise2026');
    expect(src).not.toContain('loginAs');
    expect(src).not.toContain('switchRole');
  });

  it('Separation of Duties: SUPER_ADMIN tidak memegang mutasi operasional/GCG sensitif', () => {
    expect(can('SUPER_ADMIN', 'user:manage')).toBe(true);
    expect(can('SUPER_ADMIN', 'audit:read')).toBe(true);
    expect(can('SUPER_ADMIN', 'wbs:read')).toBe(true);
    expect(can('SUPER_ADMIN', 'payroll:manage')).toBe(false);
    expect(can('SUPER_ADMIN', 'recruitment:approve_mpp')).toBe(false);
    expect(can('SUPER_ADMIN', 'disciplinary:manage')).toBe(false);
    expect(can('SUPER_ADMIN', 'letter:dispose')).toBe(false);
    expect(can('SUPER_ADMIN', 'kpi:approve')).toBe(false);
    expect(can('SUPER_ADMIN', 'appraisal:batch')).toBe(false);
  });
});
