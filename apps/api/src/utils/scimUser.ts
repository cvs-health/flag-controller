// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMCanonicalUser, SCIMIdentityState, SCIMOptions, SCIMTransactionContext } from '@better-auth/scim';
import { APIError } from 'better-auth/api';

import { SYSTEM } from '../constants/common.js';
import type { UsersService } from 'services/usersService.js';

/** Audit actor for changes made by a SCIM connection. */
export const scimActorId = (connectionId: string) => `${SYSTEM}:scim:${connectionId}`;

export const scimError = (scimType: 'invalidValue' | 'mutability', detail: string) =>
  new APIError('BAD_REQUEST', {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
    status: '400',
    scimType,
    detail,
  });

/**
 * Links SCIM users to Flag Controller users by the IdP subject that SSO sign-in also matches on.
 * A user the directory creates gets the subject in `user.create.before` (see `src/auth.ts`).
 */
export function createScimIdentity(
  connectionId: string,
  getUsersService: () => Pick<UsersService, 'findByExternalId' | 'logProvisioned' | 'setActive'>,
  joinOrganization: (userId: string) => Promise<unknown>,
) {
  const actorId = scimActorId(connectionId);

  return {
    // A user who signed in with SSO first already holds this subject, so the directory adopts that account.
    resolveUser: async ({ resource }: { resource: Pick<SCIMCanonicalUser, 'externalId'> }) => {
      if (!resource.externalId?.trim()) {
        throw scimError('invalidValue', 'externalId is required. Set it to the subject SSO sign-in sends.');
      }
      const user = await getUsersService().findByExternalId(resource.externalId);

      return user ? { action: 'link', userId: user.id, profile: 'manage' } : { action: 'create' };
    },

    // Runs inside the SCIM transaction on every User write, so a rollback drops the memberships and audit rows too.
    // The plugin itself ends an inactive user's sessions.
    reconcileUser: async (
      { userId, active, sources }: Pick<SCIMIdentityState, 'userId' | 'active' | 'sources'>,
      { database }: { database: Pick<SCIMTransactionContext['database'], 'findOne'> },
    ) => {
      const usersService = getUsersService();
      // A DELETE removes this connection's source, which deprovisions rather than provisions.
      const source = sources.find((source) => source.connectionId === connectionId);

      if (source) {
        const [scimUser, user] = await Promise.all([
          database.findOne<{ externalId?: string | null }>({
            model: 'scimUser',
            where: [{ field: 'id', value: source.id }],
          }),
          database.findOne<{ externalId?: string | null }>({ model: 'user', where: [{ field: 'id', value: userId }] }),
        ]);
        if (!scimUser?.externalId || scimUser.externalId !== user?.externalId) {
          throw scimError('mutability', "externalId can't change: SSO sign-in finds the user by it.");
        }
        await joinOrganization(userId);
        await usersService.logProvisioned(userId, actorId);
      }
      await usersService.setActive(userId, active, actorId);
    },
  } satisfies NonNullable<SCIMOptions['identity']>;
}
