// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { createTestDatabase, describeWithDatabase } from 'test/database.js';
import { initializeAuthConfig } from 'utils/getAuthConfig.js';

vi.unmock('better-auth/minimal');
vi.unmock('better-auth/plugins');

const scimToken = 'scim-test-token-0123456789abcdef0123';

// Fails the first users UPDATE after a log insert succeeds in the same transaction: that is setActive, right
// after logProvisioned.
const FAIL_AFTER_AUDIT = `
  CREATE FUNCTION mark_audited() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    PERFORM set_config('test.audited', 'on', true);
    RETURN NULL;
  END $$;
  CREATE FUNCTION fail_when_audited() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    IF current_setting('test.audited', true) = 'on' THEN
      RAISE EXCEPTION 'forced failure after the provisioning audit';
    END IF;
    RETURN NULL;
  END $$;
  CREATE TRIGGER mark_audited AFTER INSERT ON logs FOR EACH ROW EXECUTE FUNCTION mark_audited();
  CREATE TRIGGER fail_when_audited BEFORE UPDATE ON users FOR EACH STATEMENT EXECUTE FUNCTION fail_when_audited();
`;
const ALLOW_AFTER_AUDIT = `
  DROP TRIGGER IF EXISTS mark_audited ON logs;
  DROP TRIGGER IF EXISTS fail_when_audited ON users;
  DROP FUNCTION IF EXISTS mark_audited, fail_when_audited;
`;

describeWithDatabase('SCIM provisioning audit against a database', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let auth: typeof import('../auth.js')['auth'];

  // Every query here selects only ids.
  const query = async (sql: string, values: unknown[] = []) =>
    (await database.pool.query<{ id: string }>(sql, values)).rows;
  const provisioningAudits = async (email: string) =>
    query(
      `SELECT logs.id FROM logs JOIN users ON users.id = logs.subject_id
       WHERE logs.subject_type = 'user' AND logs.action = 'create' AND users.email = $1`,
      [email],
    );
  const scimUsers = async (email: string) =>
    query('SELECT scim_users.id FROM scim_users JOIN users ON users.id = scim_users.user_id WHERE users.email = $1', [
      email,
    ]);

  const scim = (method: string, path: string, body: object) =>
    auth.handler(
      new Request(`http://localhost:3000/api/auth/scim/v2${path}`, {
        method,
        headers: { authorization: `Bearer ${scimToken}`, 'content-type': 'application/scim+json' },
        body: JSON.stringify({ schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'], ...body }),
      }),
    );
  const scimUser = (email: string, externalId: string) => ({
    userName: email,
    externalId,
    name: { givenName: 'Ada', familyName: 'Lovelace' },
    emails: [{ value: email, primary: true }],
    active: true,
  });

  beforeAll(async () => {
    database = await createTestDatabase();
    Object.assign(process.env, {
      DATABASE_URL: database.url,
      BETTER_AUTH_SECRET: 'test-better-auth-secret-0123456789abcdef',
      BETTER_AUTH_URL: 'http://localhost:3000',
      SCIM_BEARER_TOKEN: scimToken,
      IDENTITY_USERS_MODE: 'external',
      IDENTITY_TEAMS_MODE: 'local',
      IDENTITY_APPLICATIONS_MODE: 'local',
      IDENTITY_DEFAULT_TEAM: 'false',
    });
    await initializeAuthConfig();
    ({ auth } = await import('../auth.js'));
    // SCIM refuses to provision before the first sign-in has created the organization.
    await query(
      `INSERT INTO organizations (id, name, slug, created_at) VALUES ('org-default', 'default', 'default', now())`,
    );
  });

  afterEach(async () => {
    await query(ALLOW_AFTER_AUDIT);
  });

  afterAll(async () => {
    const { pool } = await import('../plugins/drizzle.js');
    await pool.end();
    await database?.drop();
  });

  it('rolls back the audit of a new user when a later write fails, and audits the retry once', async () => {
    const email = 'ada@example.com';
    await query(FAIL_AFTER_AUDIT);

    const failed = await scim('POST', '/Users', scimUser(email, 'oidc-subject-ada'));

    expect(failed.status).toBe(500);
    expect(await query('SELECT id FROM users WHERE email = $1', [email])).toEqual([]);
    expect(await query(`SELECT id FROM logs WHERE subject_type = 'user'`)).toEqual([]);

    await query(ALLOW_AFTER_AUDIT);
    const created = await scim('POST', '/Users', scimUser(email, 'oidc-subject-ada'));
    const rows = await scimUsers(email);

    expect(created.status).toBe(201);
    expect(rows).toHaveLength(1);
    expect(await provisioningAudits(email)).toHaveLength(1);

    const replaced = await scim('PUT', `/Users/${rows[0].id}`, {
      ...scimUser(email, 'oidc-subject-ada'),
      displayName: 'Ada',
    });

    expect(replaced.status).toBe(200);
    expect(await provisioningAudits(email)).toHaveLength(1);
  });

  it('rolls back the audit of a linked account when a later write fails, and audits the retry once', async () => {
    const email = 'grace@example.com';
    await query(
      `INSERT INTO users (id, name, email, email_verified, external_id) VALUES ('user-grace', 'Grace', $1, true, 'oidc-subject-grace')`,
      [email],
    );
    await query(FAIL_AFTER_AUDIT);

    const failed = await scim('POST', '/Users', scimUser(email, 'oidc-subject-grace'));

    expect(failed.status).toBe(500);
    expect(await scimUsers(email)).toEqual([]);
    expect(await provisioningAudits(email)).toEqual([]);

    await query(ALLOW_AFTER_AUDIT);
    const linked = await scim('POST', '/Users', scimUser(email, 'oidc-subject-grace'));

    expect(linked.status).toBe(201);
    expect(await query('SELECT id FROM users WHERE email = $1', [email])).toEqual([{ id: 'user-grace' }]);
    expect(await scimUsers(email)).toHaveLength(1);
    expect(await provisioningAudits(email)).toHaveLength(1);
  });
});
