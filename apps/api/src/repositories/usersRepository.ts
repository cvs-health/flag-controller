// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, inArray, count, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { RepositoryListParams } from '../types/repositories.js';

import { teamMembers, users } from 'db/schema/auth.js';
import withPagination from 'utils/withPagination.js';
import getOrderByFromSort from 'utils/getOrderByFromSort.js';

const USERS_TABLE_COLUMNS = {
  createdAt: users.createdAt,
  email: users.email,
  id: users.id,
  name: users.name,
  updatedAt: users.updatedAt,
};

export type ListUsersFilters = {
  teamIds?: string[];
  userIds?: string[];
};
export type UsersRepository = ReturnType<typeof createUsersRepository>;

function buildListConditions(filters?: ListUsersFilters) {
  const conditions = [];

  if (filters?.userIds?.length) {
    conditions.push(inArray(users.id, filters.userIds));
  }

  if (filters?.teamIds?.length) {
    conditions.push(inArray(teamMembers.teamId, filters.teamIds));
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function createUsersRepository(db: NodePgDatabase) {
  return {
    list: async (params: RepositoryListParams<ListUsersFilters>) => {
      const whereCondition = buildListConditions(params.filters);
      const orderBy = getOrderByFromSort(users, 'updatedAt:asc', params.sort);

      const baseQuery = db.select(USERS_TABLE_COLUMNS).from(users).where(whereCondition).orderBy(orderBy).$dynamic();

      const query = params.filters?.teamIds?.length
        ? baseQuery.innerJoin(teamMembers, eq(users.id, teamMembers.userId))
        : baseQuery;

      withPagination(query, params.pagination);

      return await query;
    },
    count: async (params?: Omit<RepositoryListParams<ListUsersFilters>, 'pagination'>) => {
      const whereCondition = buildListConditions(params?.filters);
      const baseQuery = db.select({ count: count() }).from(users).where(whereCondition);

      const query = params?.filters?.teamIds?.length
        ? baseQuery.innerJoin(teamMembers, eq(users.id, teamMembers.userId))
        : baseQuery;

      const [result = { count: 0 }] = await query;

      return result.count;
    },
    findByExternalId: async (externalId: string) => {
      const [user = null] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.externalId, externalId))
        .limit(1);

      return user;
    },
    setExternalId: async (userId: string, externalId: string) => {
      await db.update(users).set({ externalId }).where(eq(users.id, userId));
    },
    isDeactivated: async (userId: string) => {
      const [user] = await db
        .select({ deactivatedAt: users.deactivatedAt })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      return Boolean(user?.deactivatedAt);
    },
    /** Returns the user only when this call changed their state. */
    setDeactivated: async (userId: string, deactivated: boolean) => {
      const [user = null] = await db
        .update(users)
        .set({ deactivatedAt: deactivated ? sql`now()` : null })
        .where(and(eq(users.id, userId), deactivated ? isNull(users.deactivatedAt) : isNotNull(users.deactivatedAt)))
        .returning({ id: users.id, email: users.email });

      return user;
    },
  };
}

export default createUsersRepository;
