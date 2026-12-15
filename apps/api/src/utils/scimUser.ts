// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMOptions } from '@better-auth/scim';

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
  getUsersService: () => UsersService,
): NonNullable<SCIMOptions['identity']> {
  return {
    // A user who signed in with SSO first already holds this subject, so the directory adopts that account.
    resolveUser: async ({ resource }) => {
      const user = resource.externalId ? await getUsersService().findByExternalId(resource.externalId) : null;

      return user ? { action: 'link', userId: user.id, profile: 'manage' } : { action: 'create' };
    },

    // Runs inside the SCIM transaction. The plugin itself ends an inactive user's sessions.
    reconcileUser: ({ userId, active }) => getUsersService().setActive(userId, active, scimActorId(connectionId)),
  };
}
