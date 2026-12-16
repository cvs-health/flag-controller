// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMCanonicalUser, SCIMIdentityState, SCIMOptions } from '@better-auth/scim';

import { SYSTEM } from '../constants/common.js';
import type { UsersService } from 'services/usersService.js';

/** Audit actor for changes made by a SCIM connection. */
export const scimActorId = (connectionId: string) => `${SYSTEM}:scim:${connectionId}`;

/**
 * Links SCIM users to Flag Controller users by the IdP subject that SSO sign-in also matches on.
 * A user the directory creates gets the subject in `user.create.before` (see `src/auth.ts`).
 */
export function createScimIdentity(
  connectionId: string,
  getUsersService: () => Pick<UsersService, 'findByExternalId' | 'logProvisioned' | 'setActive'>,
) {
  const actorId = scimActorId(connectionId);

  return {
    // A user who signed in with SSO first already holds this subject, so the directory adopts that account.
    resolveUser: async ({ resource }: { resource: Pick<SCIMCanonicalUser, 'externalId'> }) => {
      const user = resource.externalId ? await getUsersService().findByExternalId(resource.externalId) : null;

      return user ? { action: 'link', userId: user.id, profile: 'manage' } : { action: 'create' };
    },

    // Runs inside the SCIM transaction on every User write, so a rollback drops the audit rows too.
    // The plugin itself ends an inactive user's sessions.
    reconcileUser: async ({ userId, active, sources }: Pick<SCIMIdentityState, 'userId' | 'active' | 'sources'>) => {
      const usersService = getUsersService();

      // A DELETE removes this connection's source, which deprovisions rather than provisions.
      if (sources.some((source) => source.connectionId === connectionId)) {
        await usersService.logProvisioned(userId, actorId);
      }
      await usersService.setActive(userId, active, actorId);
    },
  } satisfies NonNullable<SCIMOptions['identity']>;
}
