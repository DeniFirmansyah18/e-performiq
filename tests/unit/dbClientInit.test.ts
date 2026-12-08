import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';

const tempRoots: string[] = [];

afterEach(async () => {
  const g = globalThis as unknown as {
    __eperformiqDb?: unknown;
    __eperformiqSql?: unknown;
    __eperformiqPgliteClients?: Array<{ close: () => Promise<void> }>;
  };

  for (const client of g.__eperformiqPgliteClients ?? []) {
    try {
      await client.close();
    } catch {
      /* abaikan saat cleanup test */
    }
  }
  g.__eperformiqPgliteClients = [];
  delete g.__eperformiqDb;
  delete g.__eperformiqSql;
  delete process.env.PGLITE_DATA_DIR;
  vi.resetModules();

  for (const dir of tempRoots.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('db client PGlite initialization', () => {
  it('menginisialisasi PGlite pada direktori baru tanpa terblokir oleh file penanda', async () => {
    const root = mkdtempSync(join(tmpdir(), 'epq-db-init-'));
    tempRoots.push(root);
    const dataDir = join(root, 'fresh-pglite');
    process.env.PGLITE_DATA_DIR = dataDir;

    vi.resetModules();
    const { db } = await import('@/lib/db/client');

    const res = await db.execute(sql`SELECT 1 AS ok`);
    expect(res.rows[0]).toEqual({ ok: 1 });
    expect(existsSync(join(dataDir, '.eperformiq-lock'))).toBe(true);
  });
});
