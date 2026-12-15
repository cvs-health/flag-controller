// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createServiceWithMocks, mockRepositories } from 'test/testUtils.js';
import { createScimIdentity, scimActorId } from '../scimUser.js';

type Identity = ReturnType<typeof createScimIdentity>;
type ResolveArgs = Parameters<NonNullable<Identity['resolveUser']>>;
type ReconcileArgs = Parameters<NonNullable<Identity['reconcileUser']>>;

const connectionId = 'entra-contoso';
const oid = '0e7a3f52-6c1d-4b9e-a4f8-2d5c7b9e1a03';
const userId = 'bJB6nVXAOQeYlunWrVSOWuTAQFfdl6Ck';
const identity = createScimIdentity(connectionId, () => createServiceWithMocks.users);

function resolve(externalId?: string) {
  return identity.resolveUser?.(
    {
      connectionId,
      provisioningDomainId: connectionId,
      resource: { userName: 'ada.lovelace@contoso.com', primaryEmail: 'ada.lovelace@contoso.com', externalId },
    } as unknown as ResolveArgs[0],
    {} as ResolveArgs[1],
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('resolveUser', () => {
  it('adopts the account of a user who signed in with SSO first', async () => {
    mockRepositories.usersRepository.findByExternalId.mockResolvedValue({ id: userId });

    expect(await resolve(oid)).toEqual({ action: 'link', userId, profile: 'manage' });
    expect(mockRepositories.usersRepository.findByExternalId).toHaveBeenCalledExactlyOnceWith(oid);
  });

  it('creates a user when nobody holds the subject yet', async () => {
    mockRepositories.usersRepository.findByExternalId.mockResolvedValue(null);

    expect(await resolve(oid)).toEqual({ action: 'create' });
  });

  it('creates without looking anyone up when the directory sends no externalId', async () => {
    expect(await resolve()).toEqual({ action: 'create' });
    expect(mockRepositories.usersRepository.findByExternalId).not.toHaveBeenCalled();
  });
});

describe('reconcileUser', () => {
  it.each([false, true])('sets active=%s as the SCIM connection', async (active) => {
    await identity.reconcileUser?.({ userId, active, sources: [] }, {} as ReconcileArgs[1]);

    expect(mockRepositories.usersRepository.setDeactivated).toHaveBeenCalledExactlyOnceWith(userId, !active);
  });

  it('names the connection as the audit actor', () => {
    expect(scimActorId(connectionId)).toBe('system:scim:entra-contoso');
  });
});
