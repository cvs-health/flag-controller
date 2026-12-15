// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMOptions } from '@better-auth/scim';

import type { UsersService } from 'services/usersService.js';

/**
 * Links SCIM users to Flag Controller users by the IdP subject that SSO sign-in also matches on.
 * A user the directory creates gets the subject in `user.create.before` (see `src/auth.ts`).
 */
export function createScimIdentity(getUsersService: () => UsersService): NonNullable<SCIMOptions['identity']> {
  return {
    // A user who signed in with SSO first already holds this subject, so the directory adopts that account.
    resolveUser: async ({ resource }) => {
      const user = resource.externalId ? await getUsersService().findByExternalId(resource.externalId) : null;

      return user ? { action: 'link', userId: user.id, profile: 'manage' } : { action: 'create' };
    },
  };
}
