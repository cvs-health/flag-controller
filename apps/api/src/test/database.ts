// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { describe } from 'vitest';

const adminUrl = process.env.TEST_DATABASE_URL;

/** Runs only when TEST_DATABASE_URL names a Postgres server the tests may create and drop databases on. */
export const describeWithDatabase = adminUrl ? describe : describe.skip;

/** A migrated database of the caller's own, which `drop` removes. */
export async function createTestDatabase() {
  if (!adminUrl) {
    throw new Error('TEST_DATABASE_URL is not set');
  }
  const name = `fc_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.href });
  /** End every pool on the database first. */
  const drop = async () => {
    await pool.end();
    // pool.end() resolves before the sockets close, and terminating one still closing is an uncaught error.
    for (let attempt = 0; attempt < 100; attempt++) {
      const { rows } = await admin.query('SELECT 1 FROM pg_stat_activity WHERE datname = $1', [name]);
      if (!rows.length) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  };

  try {
    await migrate(drizzle(pool), { migrationsFolder: resolve(import.meta.dirname, '../../drizzle') });
  } catch (error) {
    // Rethrow the migration error even if cleanup fails, and still close the admin client then.
    await drop().catch(() => admin.end().catch(() => undefined));
    throw error;
  }

  return { url: url.href, pool, drop };
}
