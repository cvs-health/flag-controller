// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import createAuthorizationService from 'services/authorizationService.js';
import { client, db, query, scimUser, setUpScim } from 'test/scim.js';
import createRepositories from 'utils/createRepositories.js';

vi.mock('../plugins/drizzle.js', () => import('test/scim.js'));
vi.unmock('better-auth/minimal');
vi.unmock('better-auth/plugins');

const GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const PATCH_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

describe('SCIM Groups projected onto teams, against a database', () => {
  let request: Awaited<ReturnType<typeof setUpScim>>['scim'];
  const scim = async (method: string, path: string, body: object) => (await request(method, path, body)).status;

  /** Provisions a user over SCIM and returns their SCIM id and Flag Controller id. */
  const createUser = async (name: string) => {
    expect(await scim('POST', '/Users', scimUser(`${name}@example.com`, `oidc-subject-${name}`))).toBe(201);
    const [user] = await query<{ scimId: string; userId: string }>(
      'SELECT scim_users.id AS "scimId", users.id AS "userId" FROM scim_users JOIN users ON users.id = scim_users.user_id WHERE users.email = $1',
      [`${name}@example.com`],
    );
    return user;
  };

  /** A Group whose externalId, and so its team's `external_id`, is its name unless given. Null sends none. */
  const group = (displayName: string, members: { scimId: string }[], externalId: string | null = displayName) => ({
    schemas: [GROUP_SCHEMA],
    displayName,
    ...(externalId === null ? {} : { externalId }),
    members: members.map(({ scimId }) => ({ value: scimId })),
  });
  const groupId = async (displayName: string) =>
    (await query('SELECT id FROM scim_groups WHERE display_name = $1', [displayName]))[0].id;
  const patchMembers = async (displayName: string, op: 'add' | 'remove', members: { scimId: string }[]) =>
    scim('PATCH', `/Groups/${await groupId(displayName)}`, {
      schemas: [PATCH_SCHEMA],
      Operations:
        op === 'add'
          ? [{ op, path: 'members', value: members.map(({ scimId }) => ({ value: scimId })) }]
          : members.map(({ scimId }) => ({ op, path: `members[value eq "${scimId}"]` })),
    });

  const teamId = async (externalId: string) =>
    (await query('SELECT id FROM teams WHERE external_id = $1', [externalId]))[0]?.id;
  const memberships = async (team: string) =>
    (
      await query<{ userId: string; provisioned: boolean }>(
        'SELECT user_id AS "userId", provisioned FROM team_members WHERE team_id = $1',
        [team],
      )
    ).sort((a, b) => a.userId.localeCompare(b.userId));
  const membershipAudits = async (team: string) =>
    query<{ joined: string | null; left: string | null }>(
      `SELECT new_data->>'member' AS joined, old_data->>'member' AS left FROM logs
       WHERE subject_type = 'team' AND subject_id = $1 AND (new_data ? 'member' OR old_data ? 'member')
       ORDER BY created_at`,
      [team],
    );

  /** What the API reads for a user and a team: their team list and count, the team's members, and write access. */
  const access = async (userId: string, team: string) => {
    const repositories = createRepositories(db);
    const page = { limit: 100, offset: 0 };
    return {
      teams: (await repositories.teamsRepository.list({ filters: { userId }, pagination: page })).map(({ id }) => id),
      teamCount: await repositories.teamsRepository.count({ filters: { userId } }),
      members: (await repositories.usersRepository.list({ filters: { teamIds: [team] }, pagination: page })).map(
        ({ id }) => id,
      ),
      memberCount: await repositories.usersRepository.count({ filters: { teamIds: [team] } }),
      canWrite: await createAuthorizationService({ repositories })
        .assertCanWrite(userId, 'team', team)
        .then(
          () => true,
          () => false,
        ),
    };
  };

  beforeAll(async () => {
    ({ scim: request } = await setUpScim({ IDENTITY_TEAMS_MODE: 'external' }));
  });

  afterAll(async () => {
    await client.close();
  });

  it('keeps one membership per user and team, and never removes or adopts a local one', async () => {
    const ada = await createUser('ada');
    const grace = await createUser('grace');
    expect(await scim('POST', '/Groups', group('payments', [ada]))).toBe(201);
    const payments = await teamId('payments');
    // Grace joins in Flag Controller.
    await createRepositories(db).teamsRepository.addMember(payments, grace.userId);
    const adaJoined = [{ joined: 'ada@example.com', left: null }];

    expect(await scim('PUT', `/Groups/${await groupId('payments')}`, group('payments', [ada, grace]))).toBe(200);
    expect(await memberships(payments)).toEqual(
      [
        { userId: ada.userId, provisioned: true },
        { userId: grace.userId, provisioned: false },
      ].sort((a, b) => a.userId.localeCompare(b.userId)),
    );
    expect(await membershipAudits(payments)).toEqual(adaJoined);
    expect(await access(ada.userId, payments)).toEqual({
      teams: [payments],
      teamCount: 1,
      members: expect.arrayContaining([ada.userId, grace.userId]),
      memberCount: 2,
      canWrite: true,
    });

    expect(await patchMembers('payments', 'remove', [ada, grace])).toBe(200);

    expect(await memberships(payments)).toEqual([{ userId: grace.userId, provisioned: false }]);
    expect(await membershipAudits(payments)).toEqual([...adaJoined, { joined: null, left: 'ada@example.com' }]);
    expect(await access(ada.userId, payments)).toEqual({
      teams: [],
      teamCount: 0,
      members: [grace.userId],
      memberCount: 1,
      canWrite: false,
    });
    expect(await access(grace.userId, payments)).toMatchObject({ teamCount: 1, canWrite: true });
  });

  it('creates no team for an empty Group, and keeps the team once its Group is emptied', async () => {
    const linus = await createUser('linus');

    expect(await scim('POST', '/Groups', group('billing', []))).toBe(201);
    expect(await teamId('billing')).toBeUndefined();

    expect(await patchMembers('billing', 'add', [linus])).toBe(200);
    const billing = await teamId('billing');
    expect(await memberships(billing)).toEqual([{ userId: linus.userId, provisioned: true }]);

    expect(await patchMembers('billing', 'remove', [linus])).toBe(200);
    expect(await teamId('billing')).toBe(billing);
    expect(await memberships(billing)).toEqual([]);
  });

  it.each([
    ['changes', 'grp-other'],
    ['drops', null],
  ])("refuses a Group that %s its team's externalId, and keeps its members", async (_, externalId) => {
    const name = `ledger-${externalId ?? 'none'}`;
    const [olga, pia] = [await createUser(`olga-${name}`), await createUser(`pia-${name}`)];
    expect(await scim('POST', '/Groups', group(name, [olga]))).toBe(201);
    const ledger = await teamId(name);

    expect(await scim('PUT', `/Groups/${await groupId(name)}`, group(name, [olga, pia], externalId))).toBe(400);

    expect(await memberships(ledger)).toEqual([{ userId: olga.userId, provisioned: true }]);
    expect(await query('SELECT external_id FROM teams WHERE id = $1', [ledger])).toEqual([{ external_id: name }]);
    expect(await query('SELECT external_id FROM scim_groups WHERE display_name = $1', [name])).toEqual([
      { external_id: name },
    ]);
  });

  it('projects a Group of 1,000 members, and refuses a 1,001st', { timeout: 300_000 }, async () => {
    const tooMany = Array.from({ length: 1001 }, (_, index) => ({ scimId: `missing-${index}` }));
    expect(await scim('POST', '/Groups', group('too-many', tooMany))).toBe(400);

    const members: { scimId: string; userId: string }[] = [];
    for (let index = 0; index < 1000; index++) {
      members.push(await createUser(`bulk-${index}`));
    }

    expect(await scim('POST', '/Groups', group('bulk', members))).toBe(201);
    const bulk = await teamId('bulk');
    expect(await memberships(bulk)).toHaveLength(1000);

    const extra = await createUser('extra');
    expect(await patchMembers('bulk', 'add', [extra])).toBe(400);
    expect(await memberships(bulk)).toHaveLength(1000);
  });
});
