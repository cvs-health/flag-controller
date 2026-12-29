// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { resolve } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { stubSsoEnv } from './sso.js';
import { initializeAuthConfig } from '../utils/getAuthConfig.js';

export const scimToken = 'scim-test-token-0123456789abcdef0123';

/**
 * An in-memory Postgres for this test file. Stand it in for the app's pool before anything imports auth.ts:
 * `vi.mock('../plugins/drizzle.js', () => import('test/scim.js'))`, and `vi.unmock` the Better Auth modules
 * `test/setup.ts` mocks.
 */
export const client = new PGlite();
export const db = drizzle(client) as unknown as NodePgDatabase;

export const query = async <T = { id: string }>(sql: string, params: unknown[] = []) =>
  (await client.query<T>(sql, params)).rows;

/** Migrates, signs in with SSO and SCIM, loads Better Auth, and creates the default organization SCIM needs. */
export async function setUpScim(env: Record<string, string> = {}) {
  await migrate(drizzle(client), { migrationsFolder: resolve(import.meta.dirname, '../../drizzle') });
  stubSsoEnv({
    BETTER_AUTH_SECRET: 'test-better-auth-secret-0123456789abcdef',
    BETTER_AUTH_URL: 'http://localhost:3000',
    SCIM_BEARER_TOKEN: scimToken,
    IDENTITY_USERS_MODE: 'external',
    IDENTITY_DEFAULT_TEAM: 'false',
    ...env,
  });
  await initializeAuthConfig();
  const { auth } = await import('../auth.js');
  await query(
    `INSERT INTO organizations (id, name, slug, created_at) VALUES ('org-default', 'default', 'default', now())`,
  );

  /** Sends a SCIM request, with the User schema unless the body names one. */
  const scim = (method: string, path: string, body?: object) =>
    auth.handler(
      new Request(`http://localhost:3000/api/auth/scim/v2${path}`, {
        method,
        headers: { authorization: `Bearer ${scimToken}`, 'content-type': 'application/scim+json' },
        body: body && JSON.stringify({ schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'], ...body }),
      }),
    );

  return { auth, scim };
}

export const scimUser = (email: string, externalId: string) => ({
  userName: email,
  externalId,
  name: { givenName: 'Ada', familyName: 'Lovelace' },
  emails: [{ value: email, primary: true }],
  active: true,
});
