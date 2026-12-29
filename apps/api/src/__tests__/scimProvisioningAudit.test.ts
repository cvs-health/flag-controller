// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { client, query, scimUser, setUpScim } from 'test/scim.js';

vi.mock('../plugins/drizzle.js', () => import('test/scim.js'));
vi.unmock('better-auth/minimal');
vi.unmock('better-auth/plugins');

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

describe('SCIM provisioning audit against a database', () => {
  let scim: Awaited<ReturnType<typeof setUpScim>>['scim'];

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
  const memberships = async (email: string) =>
    query('SELECT members.id FROM members JOIN users ON users.id = members.user_id WHERE users.email = $1', [email]);

  beforeAll(async () => {
    ({ scim } = await setUpScim());
  });

  afterEach(async () => {
    await client.exec(ALLOW_AFTER_AUDIT);
  });

  afterAll(async () => {
    await client.close();
  });

  it('rolls back the audit of a new user when a later write fails, and audits the retry once', async () => {
    const email = 'ada@example.com';
    await client.exec(FAIL_AFTER_AUDIT);

    const failed = await scim('POST', '/Users', scimUser(email, 'oidc-subject-ada'));

    expect(failed.status).toBe(500);
    expect(await query('SELECT id FROM users WHERE email = $1', [email])).toEqual([]);
    expect(await query(`SELECT id FROM logs WHERE subject_type = 'user'`)).toEqual([]);
    expect(await query('SELECT id FROM members')).toEqual([]);

    await client.exec(ALLOW_AFTER_AUDIT);
    const created = await scim('POST', '/Users', scimUser(email, 'oidc-subject-ada'));
    const rows = await scimUsers(email);

    expect(created.status).toBe(201);
    expect(rows).toHaveLength(1);
    expect(await provisioningAudits(email)).toHaveLength(1);
    expect(await memberships(email)).toHaveLength(1);

    const replaced = await scim('PUT', `/Users/${rows[0].id}`, {
      ...scimUser(email, 'oidc-subject-ada'),
      displayName: 'Ada',
    });

    expect(replaced.status).toBe(200);
    expect(await provisioningAudits(email)).toHaveLength(1);
    expect(await memberships(email)).toHaveLength(1);
  });

  it('rolls back the audit of a linked account when a later write fails, and audits the retry once', async () => {
    const email = 'grace@example.com';
    await query(
      `INSERT INTO users (id, name, email, email_verified, external_id) VALUES ('user-grace', 'Grace', $1, true, 'oidc-subject-grace')`,
      [email],
    );
    await client.exec(FAIL_AFTER_AUDIT);

    const failed = await scim('POST', '/Users', scimUser(email, 'oidc-subject-grace'));

    expect(failed.status).toBe(500);
    expect(await scimUsers(email)).toEqual([]);
    expect(await provisioningAudits(email)).toEqual([]);
    expect(await memberships(email)).toEqual([]);

    await client.exec(ALLOW_AFTER_AUDIT);
    const linked = await scim('POST', '/Users', scimUser(email, 'oidc-subject-grace'));

    expect(linked.status).toBe(201);
    expect(await query('SELECT id FROM users WHERE email = $1', [email])).toEqual([{ id: 'user-grace' }]);
    expect(await scimUsers(email)).toHaveLength(1);
    expect(await provisioningAudits(email)).toHaveLength(1);
    expect(await memberships(email)).toHaveLength(1);
  });

  it('refuses a user without an externalId, and a change to it', async () => {
    const email = 'hopper@example.com';

    const missing = await scim('POST', '/Users', { ...scimUser(email, ''), externalId: undefined });
    expect(missing.status).toBe(400);
    expect(await query('SELECT id FROM users WHERE email = $1', [email])).toEqual([]);

    const created = await scim('POST', '/Users', scimUser(email, 'oidc-subject-hopper'));
    const [{ id }] = await scimUsers(email);
    const changed = await scim('PUT', `/Users/${id}`, scimUser(email, 'oidc-subject-other'));

    expect(created.status).toBe(201);
    expect(changed.status).toBe(400);
    expect(await query('SELECT external_id AS id FROM scim_users WHERE id = $1', [id])).toEqual([
      { id: 'oidc-subject-hopper' },
    ]);
  });
});
