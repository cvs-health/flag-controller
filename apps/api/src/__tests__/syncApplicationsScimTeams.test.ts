// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { client, db, query, scimUser, setUpScim } from 'test/scim.js';
import createRepositories from 'utils/createRepositories.js';
import createServices from 'utils/createServices.js';
import { createWithTransaction } from 'utils/withTransaction.js';

vi.mock('../plugins/drizzle.js', () => import('test/scim.js'));
vi.unmock('better-auth/minimal');
vi.unmock('better-auth/plugins');

// Sync writes its creates before its updates, so failing every applications UPDATE fails the sync after a create.
const FAIL_UPDATES = `
  CREATE FUNCTION fail_update() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    RAISE EXCEPTION 'forced failure of an application update';
  END $$;
  CREATE TRIGGER fail_update BEFORE UPDATE ON applications FOR EACH STATEMENT EXECUTE FUNCTION fail_update();
`;
const ALLOW_UPDATES = `
  DROP TRIGGER IF EXISTS fail_update ON applications;
  DROP FUNCTION IF EXISTS fail_update;
`;

describe('Application sync against teams from SCIM Groups, against a database', () => {
  let request: Awaited<ReturnType<typeof setUpScim>>['scim'];
  const scim = async (method: string, path: string, body?: object) => (await request(method, path, body)).status;
  const checkout = { externalId: 'app-checkout', name: 'checkout', teamExternalId: 'payments' };
  const syncApplications = (applications = [checkout], dryRun = false) => {
    const { applicationsService } = createServices(createRepositories(db), createWithTransaction(db));

    return applicationsService.syncApplications({ source: 'registry', applications, dryRun });
  };
  const applicationTeams = () =>
    query<{ externalId: string; teamExternalId: string }>(
      `SELECT applications.external_id AS "externalId", teams.external_id AS "teamExternalId"
       FROM applications JOIN teams ON teams.id = applications.team_id ORDER BY applications.external_id`,
    );

  beforeAll(async () => {
    ({ scim: request } = await setUpScim({
      SYNC_BEARER_TOKEN: 'sync-test-token-0123456789abcdef01234567',
      IDENTITY_TEAMS_MODE: 'external',
      IDENTITY_APPLICATIONS_MODE: 'external',
    }));
  });

  afterEach(async () => {
    await client.exec(ALLOW_UPDATES);
  });

  afterAll(async () => {
    await client.close();
  });

  it('waits for the Group to project a team, writes nothing on a dry run, and stops at a deleted Group', async () => {
    expect(
      await scim('POST', '/Groups', {
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
        displayName: 'payments',
        externalId: 'payments',
        members: [],
      }),
    ).toBe(201);

    expect((await syncApplications()).results).toEqual([
      { externalId: 'app-checkout', result: 'skipped', reason: 'team_missing' },
    ]);

    expect(await scim('POST', '/Users', scimUser('ada@example.com', 'oidc-subject-ada'))).toBe(201);
    const [ada] = await query('SELECT id FROM scim_users');
    const [group] = await query('SELECT id FROM scim_groups');
    expect(
      await scim('PATCH', `/Groups/${group.id}`, {
        schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'],
        Operations: [{ op: 'add', path: 'members', value: [{ value: ada.id }] }],
      }),
    ).toBe(200);

    expect(await syncApplications([checkout], true)).toMatchObject({
      dryRun: true,
      results: [{ externalId: 'app-checkout', result: 'created' }],
    });
    expect(await query('SELECT id FROM applications')).toEqual([]);
    expect(await query(`SELECT id FROM logs WHERE actor_id LIKE 'system:sync:%'`)).toEqual([]);

    expect((await syncApplications()).results).toEqual([{ externalId: 'app-checkout', result: 'created' }]);
    expect(await applicationTeams()).toEqual([{ externalId: 'app-checkout', teamExternalId: 'payments' }]);

    expect(await scim('DELETE', `/Groups/${group.id}`)).toBe(204);
    const cart = { ...checkout, externalId: 'app-cart', name: 'cart' };

    expect((await syncApplications([checkout, cart])).results).toEqual([
      { externalId: 'app-checkout', result: 'skipped', reason: 'team_missing' },
      { externalId: 'app-cart', result: 'skipped', reason: 'team_missing' },
    ]);
    expect(await applicationTeams()).toEqual([{ externalId: 'app-checkout', teamExternalId: 'payments' }]);
  });

  it('rolls back the creates and their audit rows when a later update fails, and applies them on retry', async () => {
    expect(await scim('POST', '/Users', scimUser('grace@example.com', 'oidc-subject-grace'))).toBe(201);
    const [grace] = await query(`SELECT id FROM scim_users WHERE external_id = 'oidc-subject-grace'`);
    for (const name of ['billing', 'shipping']) {
      expect(
        await scim('POST', '/Groups', {
          schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
          displayName: name,
          externalId: name,
          members: [{ value: grace.id }],
        }),
      ).toBe(201);
    }
    const invoice = { externalId: 'app-invoice', name: 'invoice', teamExternalId: 'billing' };
    const ledger = { externalId: 'app-ledger', name: 'ledger', teamExternalId: 'billing' };
    const moved = { ...invoice, teamExternalId: 'shipping' };
    expect((await syncApplications([invoice])).results).toEqual([{ externalId: 'app-invoice', result: 'created' }]);
    const before = {
      applications: await applicationTeams(),
      environments: await query('SELECT id FROM environments'),
      logs: await query('SELECT id FROM logs'),
    };

    await client.exec(FAIL_UPDATES);
    await expect(syncApplications([moved, ledger])).rejects.toMatchObject({
      cause: { message: 'forced failure of an application update' },
    });

    expect({
      applications: await applicationTeams(),
      environments: await query('SELECT id FROM environments'),
      logs: await query('SELECT id FROM logs'),
    }).toEqual(before);

    await client.exec(ALLOW_UPDATES);
    expect((await syncApplications([moved, ledger])).results).toEqual([
      { externalId: 'app-invoice', result: 'updated' },
      { externalId: 'app-ledger', result: 'created' },
    ]);
    expect(await applicationTeams()).toEqual(
      expect.arrayContaining([
        { externalId: 'app-invoice', teamExternalId: 'shipping' },
        { externalId: 'app-ledger', teamExternalId: 'billing' },
      ]),
    );
    expect(
      await query(`SELECT old_data->>'teamName' AS "from", new_data->>'teamName' AS "to" FROM logs
                   WHERE subject_type = 'application' AND action = 'edit'`),
    ).toEqual([{ from: 'billing', to: 'shipping' }]);
  });
});
