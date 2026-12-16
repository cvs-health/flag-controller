// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import { mockServices } from 'test/testUtils.js';
import { createScimIdentity } from '../scimUser.js';

const connectionId = 'entra-contoso';
const actorId = 'system:scim:entra-contoso';
const oid = '0e7a3f52-6c1d-4b9e-a4f8-2d5c7b9e1a03';
const userId = 'bJB6nVXAOQeYlunWrVSOWuTAQFfdl6Ck';
const identity = createScimIdentity(connectionId, () => mockServices.usersService);
const source = { id: 'scim-user-1', connectionId, provisioningDomainId: connectionId, active: true };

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

  it('creates without looking anyone up when the directory sends no externalId', async () => {
    expect(await identity.resolveUser({ resource: {} })).toEqual({ action: 'create' });
    expect(mockServices.usersService.findByExternalId).not.toHaveBeenCalled();
  });
});

describe('reconcileUser', () => {
  it.each([false, true])('records provisioning and sets active=%s as the connection', async (active) => {
    await identity.reconcileUser({ userId, active, sources: [{ ...source, active }] });

    expect(mockServices.usersService.logProvisioned).toHaveBeenCalledExactlyOnceWith(userId, actorId);
    expect(mockServices.usersService.setActive).toHaveBeenCalledExactlyOnceWith(userId, active, actorId);
  });

  it.each([
    ['a DELETE removed its source', []],
    ['only another connection is a source', [{ ...source, connectionId: 'okta' }]],
  ])('records no provisioning when %s', async (_, sources) => {
    await identity.reconcileUser({ userId, active: false, sources });

    expect(mockServices.usersService.logProvisioned).not.toHaveBeenCalled();
    expect(mockServices.usersService.setActive).toHaveBeenCalledExactlyOnceWith(userId, false, actorId);
  });

  it('fails without changing the active state when the audit write fails, so the transaction rolls back', async () => {
    vi.mocked(mockServices.usersService.logProvisioned).mockRejectedValue(new Error('insert failed'));

    await expect(identity.reconcileUser({ userId, active: true, sources: [source] })).rejects.toThrow('insert failed');
    expect(mockServices.usersService.setActive).not.toHaveBeenCalled();
  });
});
