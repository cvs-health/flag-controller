// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UnprocessableError } from '../../errors/AppError.js';
import { mockServices } from 'test/testUtils.js';
import { createScimProjection, mapScimGroup } from '../scimGroups.js';

const group = (displayName: string, externalId?: string) => ({
  type: 'group' as const,
  id: `scim-${displayName}`,
  displayName,
  ...(externalId ? { externalId } : {}),
});

describe('mapScimGroup', () => {
  it('maps a Group to the team with its externalId, named after the Group', () => {
    expect(mapScimGroup(group('Payments Team', 'oid-1'))).toEqual({
      groupId: 'scim-Payments Team',
      externalId: 'oid-1',
      name: 'Payments Team',
    });
  });

  it("falls back to the Group's SCIM id when it has no externalId", () => {
    expect(mapScimGroup(group('payments')).externalId).toBe('scim-payments');
  });
});

describe('createScimProjection', () => {
  const projection = createScimProjection('entra', () => ({ teamsService: mockServices.teamsService }));
  // Each SCIM request runs in its own transaction, which the callbacks receive.
  const operation = () => ({ database: {} });

  beforeEach(() => {
    vi.mocked(mockServices.teamsService.syncMemberships).mockResolvedValue([]);
  });

  it("stores each Group's SCIM id as its role, which an externalId change leaves alone", () => {
    expect(projection.roles.map({ source: group('Payments', 'oid-1') })).toEqual(['scim-Payments']);
  });

  it('syncs the team of each Group the user is in', async () => {
    await projection.reconcileUser(
      { userId: 'user-1', grants: [{ source: group('Payments', 'oid-1') }, { source: group('billing') }] },
      operation(),
    );

    expect(mockServices.teamsService.syncMemberships).toHaveBeenCalledExactlyOnceWith({
      userId: 'user-1',
      teams: [
        { groupId: 'scim-Payments', externalId: 'oid-1', name: 'Payments' },
        { groupId: 'scim-billing', externalId: 'scim-billing', name: 'billing' },
      ],
      actorId: 'system:scim:entra',
      synced: new Map(),
    });
  });

  it('removes the SCIM memberships of a user in no Group', async () => {
    await projection.reconcileUser({ userId: 'user-1', grants: [] }, operation());

    expect(mockServices.teamsService.syncMemberships).toHaveBeenCalledExactlyOnceWith({
      userId: 'user-1',
      teams: [],
      actorId: 'system:scim:entra',
      synced: new Map(),
    });
  });

  it("shares the teams it resolved across one request's users, and only that request's", async () => {
    const request = operation();
    for (const userId of ['user-1', 'user-2']) {
      await projection.reconcileUser({ userId, grants: [] }, request);
    }
    await projection.reconcileUser({ userId: 'user-3', grants: [] }, operation());

    const [first, second, other] = vi
      .mocked(mockServices.teamsService.syncMemberships)
      .mock.calls.map(([params]) => params.synced);
    expect(second).toBe(first);
    expect(other).not.toBe(first);
  });

  it("refuses a change to a Group's externalId with a SCIM error", async () => {
    vi.mocked(mockServices.teamsService.syncMemberships).mockRejectedValue(
      new UnprocessableError({ message: 'changed', detail: 'Set it back.' }),
    );

    await expect(
      projection.reconcileUser({ userId: 'user-1', grants: [{ source: group('payments') }] }, operation()),
    ).rejects.toMatchObject({ statusCode: 400, body: { scimType: 'mutability', detail: 'Set it back.' } });
  });

  it("warns once per request about a team every member's sync skipped", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(mockServices.teamsService.syncMemberships).mockResolvedValue([
      { groupId: 'scim-payments', externalId: 'payments', name: 'payments', reason: 'name_taken' },
    ]);
    const request = operation();

    for (const userId of ['user-1', 'user-2']) {
      await projection.reconcileUser({ userId, grants: [{ source: group('payments', 'payments') }] }, request);
    }

    expect(warn).toHaveBeenCalledExactlyOnceWith('SCIM Group for team "payments" (payments): name_taken');
    await projection.reconcileUser(
      { userId: 'user-1', grants: [{ source: group('payments', 'payments') }] },
      operation(),
    );
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
