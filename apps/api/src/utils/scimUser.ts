// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMOptions } from '@better-auth/scim';

/** Links SCIM users to Flag Controller users by the IdP subject that SSO sign-in also matches on. */
export function createScimIdentity(connectionId: string): NonNullable<SCIMOptions['identity']> {
  return {
    // A user who signed in with SSO first already holds this subject, so the directory adopts that account.
    resolveUser: async ({ resource }, { database }) => {
      const user = resource.externalId
        ? await database.findOne<{ id: string }>({
            model: 'user',
            where: [{ field: 'externalId', value: resource.externalId }],
          })
        : null;

      return user ? { action: 'link', userId: user.id, profile: 'manage' } : { action: 'create' };
    },

    // Stores the subject on a user the directory created, so their first SSO sign-in finds them.
    reconcileUser: async ({ userId }, { database }) => {
      const user = await database.findOne<{ externalId: string | null }>({
        model: 'user',
        where: [{ field: 'id', value: userId }],
      });
      if (!user || user.externalId) {
        return;
      }

      const source = await database.findOne<{ externalId: string | null }>({
        model: 'scimUser',
        where: [
          { field: 'connectionId', value: connectionId },
          { field: 'userId', value: userId },
        ],
      });
      if (source?.externalId) {
        await database.update({
          model: 'user',
          where: [{ field: 'id', value: userId }],
          update: { externalId: source.externalId },
        });
      }
    },
  };
}
