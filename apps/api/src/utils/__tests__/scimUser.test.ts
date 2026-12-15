// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import { createScimIdentity } from '../scimUser.js';

type Identity = ReturnType<typeof createScimIdentity>;
type ResolveArgs = Parameters<NonNullable<Identity['resolveUser']>>;
type ReconcileArgs = Parameters<NonNullable<Identity['reconcileUser']>>;

const connectionId = 'entra-contoso';
const oid = '0e7a3f52-6c1d-4b9e-a4f8-2d5c7b9e1a03';
const userId = 'bJB6nVXAOQeYlunWrVSOWuTAQFfdl6Ck';
const identity = createScimIdentity(connectionId);

function fakeDatabase(rows: {
  user?: { id: string; externalId: string | null } | null;
  scimUser?: { externalId: string | null } | null;
}) {
  const findOne = vi.fn(async ({ model }: { model: string }) => rows[model as keyof typeof rows] ?? null);
  const update = vi.fn();
  return { findOne, update, database: { findOne, update } };
}

function resolve(database: unknown, externalId?: string) {
  return identity.resolveUser?.(
    {
      connectionId,
      provisioningDomainId: connectionId,
      resource: { userName: 'ada.lovelace@contoso.com', primaryEmail: 'ada.lovelace@contoso.com', externalId },
    } as unknown as ResolveArgs[0],
    { database } as ResolveArgs[1],
  );
}

function reconcile(database: unknown) {
  return identity.reconcileUser?.({ userId, active: true, sources: [] }, { database } as ReconcileArgs[1]);
}

describe('resolveUser', () => {
  it('adopts the account of a user who signed in with SSO first', async () => {
    const { database, findOne } = fakeDatabase({ user: { id: userId, externalId: oid } });

    expect(await resolve(database, oid)).toEqual({ action: 'link', userId, profile: 'manage' });
    expect(findOne).toHaveBeenCalledWith({ model: 'user', where: [{ field: 'externalId', value: oid }] });
  });

  it('creates a user when nobody holds the subject yet', async () => {
    const { database } = fakeDatabase({ user: null });

    expect(await resolve(database, oid)).toEqual({ action: 'create' });
  });

  it('creates without looking anyone up when the directory sends no externalId', async () => {
    const { database, findOne } = fakeDatabase({ user: { id: userId, externalId: oid } });

    expect(await resolve(database)).toEqual({ action: 'create' });
    expect(findOne).not.toHaveBeenCalled();
  });
});

describe('reconcileUser', () => {
  it('stores the directory externalId on a user who has none, so SSO sign-in finds them', async () => {
    const { database, update } = fakeDatabase({
      user: { id: userId, externalId: null },
      scimUser: { externalId: oid },
    });

    await reconcile(database);

    expect(update).toHaveBeenCalledExactlyOnceWith({
      model: 'user',
      where: [{ field: 'id', value: userId }],
      update: { externalId: oid },
    });
  });

  it('keeps the subject a user already has', async () => {
    const { database, update } = fakeDatabase({
      user: { id: userId, externalId: oid },
      scimUser: { externalId: 'another-subject' },
    });

    await reconcile(database);

    expect(update).not.toHaveBeenCalled();
  });

  it('changes nothing when the directory sends no externalId', async () => {
    const { database, update } = fakeDatabase({
      user: { id: userId, externalId: null },
      scimUser: { externalId: null },
    });

    await reconcile(database);

    expect(update).not.toHaveBeenCalled();
  });
});
