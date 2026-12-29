// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SCIMGroupAuthorizationSource, SCIMOptions } from '@better-auth/scim';

import { UnprocessableError } from '../errors/AppError.js';
import type { SyncedTeam, TeamsService } from 'services/teamsService.js';
import { scimActorId, scimError } from './scimUser.js';

/** The SCIM transaction, which identifies the request a callback runs for. */
type Operation = { database: object };

/**
 * The team a Group maps to: one Group is one team, bound by the Group's SCIM id. The team's external id is the
 * Group's `externalId`, or its SCIM id without one.
 */
export const mapScimGroup = (group: SCIMGroupAuthorizationSource) => ({
  groupId: group.id,
  externalId: group.externalId ?? group.id,
  name: group.displayName,
});

/**
 * Turns SCIM Groups into teams and their members into team members. Better Auth stores, for each user and
 * Group, the "roles" `map` returns; here that is the Group's SCIM id, so `reconcileUser` gets one grant per
 * Group the user is in and can work out their teams from those.
 */
export function createScimProjection(
  connectionId: string,
  getServices: () => { teamsService: Pick<TeamsService, 'syncMemberships'> },
) {
  const actorId = scimActorId(connectionId);

  // Per request, so a Group's team is looked up, and its problem logged, once rather than for each member.
  const byOperation = new WeakMap<object, { synced: Map<string, SyncedTeam>; warned: Set<string> }>();
  const requestState = ({ database }: Operation) => {
    let state = byOperation.get(database);
    if (!state) {
      state = { synced: new Map(), warned: new Set() };
      byOperation.set(database, state);
    }
    return state;
  };

  return {
    roles: {
      map: ({ source }: { source: SCIMGroupAuthorizationSource }) => [source.id],
      exists: () => true,
    },

    // Runs inside the SCIM transaction, once for each user a request affects.
    reconcileUser: async (
      { userId, grants }: { userId: string; grants: readonly { source: SCIMGroupAuthorizationSource }[] },
      operation: Operation,
    ) => {
      const { synced, warned } = requestState(operation);
      const skipped = await getServices()
        .teamsService.syncMemberships({
          userId,
          teams: grants.map(({ source }) => mapScimGroup(source)),
          actorId,
          synced,
        })
        .catch((error: unknown) => {
          throw error instanceof UnprocessableError ? scimError('mutability', error.detail ?? error.message) : error;
        });
      for (const { name, externalId, reason } of skipped) {
        const message = `SCIM Group for team "${name}" (${externalId}): ${reason}`;
        if (!warned.has(message)) {
          warned.add(message);
          console.warn(message);
        }
      }
    },
  } satisfies NonNullable<SCIMOptions['projection']>;
}
