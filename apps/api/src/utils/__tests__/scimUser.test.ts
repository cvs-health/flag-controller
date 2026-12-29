// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import { mockServices } from 'test/testUtils.js';
import { createScimIdentity } from '../scimUser.js';

const connectionId = 'entra-contoso';
const actorId = 'system:scim:entra-contoso';
const oid = '0e7a3f52-6c1d-4b9e-a4f8-2d5c7b9e1a03';
const userId = 'bJB6nVXAOQeYlunWrVSOWuTAQFfdl6Ck';
const joinOrganization = vi.fn();
const identity = createScimIdentity(connectionId, () => mockServices.usersService, joinOrganization);
const source = { id: 'scim-user-1', connectionId, provisioningDomainId: connectionId, active: true };

/** Better Auth's transaction, holding the SCIM user's and the account's subjects. */
function transaction(scimExternalId: string | null = oid, userExternalId: string | null = oid) {
  const findOne = vi.fn(async ({ model }: { model: string }) => ({
    externalId: model === 'scimUser' ? scimExternalId : userExternalId,
  }));
  return { database: { findOne } } as never;
}

describe('resolveUser', () => {
  it('adopts the account of a user who signed in with SSO first', async () => {
    vi.mocked(mockServices.usersService.findByExternalId).mockResolvedValue({ id: userId });

    expect(await identity.resolveUser({ resource: { externalId: oid } })).toEqual({
      action: 'link',
      userId,
      profile: 'manage',
    });
    expect(mockServices.usersService.findByExternalId).toHaveBeenCalledExactlyOnceWith(oid);
  });

  it('creates a user when nobody holds the subject yet', async () => {
    vi.mocked(mockServices.usersService.findByExternalId).mockResolvedValue(null);

    expect(await identity.resolveUser({ resource: { externalId: oid } })).toEqual({ action: 'create' });
  });

  it.each([undefined, '', '  '])(
    'refuses a user whose externalId is %o, since SSO could not find them',
    async (externalId) => {
      await expect(identity.resolveUser({ resource: { externalId } })).rejects.toMatchObject({
        statusCode: 400,
        body: { scimType: 'invalidValue' },
      });
      expect(mockServices.usersService.findByExternalId).not.toHaveBeenCalled();
    },
  );
});

describe('reconcileUser', () => {
  it.each([false, true])('joins the organization, records provisioning and sets active=%s', async (active) => {
    await identity.reconcileUser({ userId, active, sources: [{ ...source, active }] }, transaction());

    expect(joinOrganization).toHaveBeenCalledExactlyOnceWith(userId);
    expect(mockServices.usersService.logProvisioned).toHaveBeenCalledExactlyOnceWith(userId, actorId);
    expect(mockServices.usersService.setActive).toHaveBeenCalledExactlyOnceWith(userId, active, actorId);
  });

  it.each([
    ['a DELETE removed its source', []],
    ['only another connection is a source', [{ ...source, connectionId: 'okta' }]],
  ])('records no provisioning when %s', async (_, sources) => {
    await identity.reconcileUser({ userId, active: false, sources }, transaction());

    expect(joinOrganization).not.toHaveBeenCalled();
    expect(mockServices.usersService.logProvisioned).not.toHaveBeenCalled();
    expect(mockServices.usersService.setActive).toHaveBeenCalledExactlyOnceWith(userId, false, actorId);
  });

  it.each([
    ['changed', 'another-subject', oid],
    ['removed', null, oid],
    ['missing on both', null, null],
  ])('refuses a SCIM externalId that is %s, before changing anything', async (_, scimExternalId, userExternalId) => {
    await expect(
      identity.reconcileUser({ userId, active: true, sources: [source] }, transaction(scimExternalId, userExternalId)),
    ).rejects.toMatchObject({ statusCode: 400, body: { scimType: 'mutability' } });

    expect(joinOrganization).not.toHaveBeenCalled();
    expect(mockServices.usersService.setActive).not.toHaveBeenCalled();
  });

  it('fails without changing the active state when the audit write fails, so the transaction rolls back', async () => {
    vi.mocked(mockServices.usersService.logProvisioned).mockRejectedValue(new Error('insert failed'));

    await expect(identity.reconcileUser({ userId, active: true, sources: [source] }, transaction())).rejects.toThrow(
      'insert failed',
    );
    expect(mockServices.usersService.setActive).not.toHaveBeenCalled();
  });
});
