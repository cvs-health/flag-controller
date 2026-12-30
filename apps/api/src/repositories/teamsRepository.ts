// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { teamMembers, teams } from 'db/schema/auth.js';
import { scimGroups } from 'db/schema/scim.js';
import { and, count, countDistinct, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import getOrderByFromSort from 'utils/getOrderByFromSort.js';
import { NotFoundError } from '../errors/AppError.js';
import type { IncludeFilters } from '../types/common.js';
import type { RepositoryListParams } from '../types/repositories.js';
import withPagination from '../utils/withPagination.js';

export type ListTeamsFilters = {
  applicationIds?: string[];
  organizationId?: string;
  userId?: string;
  include?: IncludeFilters;
};
export type TeamsRepository = ReturnType<typeof createTeamsRepository>;

export interface UserAccessScope {
  teamIds: string[];
}

function buildListConditions(filters?: ListTeamsFilters): SQL<unknown> | undefined {
  const conditions: SQL<unknown>[] = [];

  if (!filters?.include?.deleted) {
    conditions.push(isNull(teams.deletedAt));
  }

  if (filters?.applicationIds) {
    conditions.push(inArray(teams.id, filters.applicationIds));
  }

  if (filters?.organizationId) {
    conditions.push(eq(teams.organizationId, filters.organizationId));
  }

  if (filters?.userId) {
    conditions.push(eq(teamMembers.userId, filters.userId));
  }

  return conditions.length ? and(...conditions) : undefined;
}

/** Better Auth's (team, user) key, which its own team member inserts set too. */
const membershipKey = (teamId: string, userId: string) =>
  createHash('sha256')
    .update(JSON.stringify([teamId, userId]))
    .digest('base64url');

function createTeamsRepository(db: NodePgDatabase) {
  return {
    getAccessScope: async (userId: string) => {
      const rows = await db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .where(eq(teamMembers.userId, userId));

      return { teamIds: [...new Set(rows.map((row) => row.teamId))] };
    },

    /** Adds the user to the team. Null when they're already a member, and that membership stays as it is. */
    addMember: async (teamId: string, userId: string, provisioned = false) => {
      const [inserted = null] = await db
        .insert(teamMembers)
        .values({
          id: nanoid(),
          teamId,
          userId,
          membershipKey: membershipKey(teamId, userId),
          provisioned,
          createdAt: new Date(),
        })
        .onConflictDoNothing()
        .returning();

      return inserted;
    },

    removeMember: async (teamId: string, userId: string) => {
      const [deleted = null] = await db
        .delete(teamMembers)
        .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
        .returning();

      return deleted;
    },

    /** The teams the user is in through SCIM. */
    listProvisionedTeams: async (userId: string) =>
      db
        .select({ id: teams.id, name: teams.name })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(and(eq(teamMembers.userId, userId), eq(teamMembers.provisioned, true))),

    /** Removes the membership if SCIM made it. `left` says whether it did. */
    removeProvisionedMember: async (teamId: string, userId: string) => {
      const deleted = await db
        .delete(teamMembers)
        .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId), eq(teamMembers.provisioned, true)))
        .returning({ id: teamMembers.id });

      return { left: deleted.length > 0 };
    },

    list: async (params: RepositoryListParams<ListTeamsFilters>) => {
      const whereCondition = buildListConditions(params.filters);
      const orderBy = getOrderByFromSort(teams, 'updatedAt:asc', params.sort);

      const baseQuery = db
        .select({
          id: teams.id,
          name: teams.name,
          organizationId: teams.organizationId,
        })
        .from(teams);

      const query = params.filters?.userId
        ? baseQuery.innerJoin(teamMembers, eq(teams.id, teamMembers.teamId))
        : baseQuery;

      const dynamicQuery = query.$dynamic().where(whereCondition).orderBy(orderBy);

      withPagination(dynamicQuery, params.pagination);

      return await dynamicQuery;
    },
    count: async (params?: Omit<RepositoryListParams<ListTeamsFilters>, 'pagination'>) => {
      const whereCondition = buildListConditions(params?.filters);

      if (params?.filters?.userId) {
        const [result = { count: 0 }] = await db
          .selectDistinct({ count: countDistinct(teams.id) })
          .from(teams)
          .innerJoin(teamMembers, eq(teams.id, teamMembers.teamId))
          .where(whereCondition);

        return result.count;
      }

      const [result = { count: 0 }] = await db.select({ count: count() }).from(teams).where(whereCondition);

      return result.count;
    },
    findById: async (id: string) => {
      const [team = null] = await db.select().from(teams).where(eq(teams.id, id)).limit(1);

      return team;
    },
    findByName: async (organizationId: string, name: string) => {
      const [team = null] = await db
        .select()
        .from(teams)
        .where(and(eq(teams.organizationId, organizationId), eq(teams.name, name)))
        .limit(1);

      return team;
    },
    findByScimGroupId: async (scimGroupId: string) => {
      const [team = null] = await db.select().from(teams).where(eq(teams.scimGroupId, scimGroupId)).limit(1);

      return team;
    },
    /** Only teams whose SCIM Group still exists. Deleting a Group keeps its team. */
    listWithScimGroupByExternalIds: async (externalIds: string[]) =>
      db
        .select({ id: teams.id, externalId: teams.externalId, name: teams.name })
        .from(teams)
        .innerJoin(scimGroups, eq(scimGroups.id, teams.scimGroupId))
        .where(and(inArray(teams.externalId, externalIds), isNull(teams.deletedAt))),
    findByExternalId: async (externalId: string) => {
      const [team = null] = await db.select().from(teams).where(eq(teams.externalId, externalId)).limit(1);

      return team;
    },
    /** The new team, or null when a team with this SCIM Group, external id or name already exists. */
    createExternal: async (team: { organizationId: string; name: string; externalId: string; scimGroupId: string }) => {
      const [inserted = null] = await db
        .insert(teams)
        .values({ id: nanoid(), ...team, createdAt: new Date() })
        .onConflictDoNothing()
        .returning();

      return inserted;
    },
    getByName: async (name: string) => {
      const [team = null] = await db.select().from(teams).where(eq(teams.name, name)).limit(1);

      if (!team) {
        throw new NotFoundError({ message: 'Team not found', detail: 'Team not found.', context: { name } });
      }

      return team;
    },
    softDeleteById: async (id: string) => {
      const [updated = null] = await db
        .update(teams)
        .set({ deletedAt: sql`now()` })
        .where(eq(teams.id, id))
        .returning();

      return updated;
    },
    hardDeleteById: async (id: string) => {
      const [deleted = null] = await db.delete(teams).where(eq(teams.id, id)).returning();

      return deleted;
    },
  };
}

export default createTeamsRepository;
