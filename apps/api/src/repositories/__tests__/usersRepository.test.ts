// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { users } from 'db/schema/auth.js';
import createUsersRepository from 'repositories/usersRepository.js';
import mockDb, { type MockMethods } from 'test/mockDb.js';
import { PAGINATION_NO_LIMIT } from '../../constants/pagination.js';
import type { UsersRepository } from '../usersRepository.js';

describe('usersRepository', () => {
  let usersRepository: UsersRepository;
  let db: NodePgDatabase;
  let methods: MockMethods;

  beforeEach(() => {
    vi.clearAllMocks();
    [db, methods] = mockDb();
    usersRepository = createUsersRepository(db);
  });

  describe('list', () => {
    it('fetches based on available params', async () => {
      const params = { pagination: { limit: 10, offset: 10 }, filters: { userIds: ['user-1', 'user-2'] } };

      await usersRepository.list(params);

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(and(inArray(users.id, params.filters.userIds)));
      expect(methods.limit).toHaveBeenCalledExactlyOnceWith(params.pagination.limit);
      expect(methods.offset).toHaveBeenCalledExactlyOnceWith(params.pagination.offset);
    });

    it('fetches based on unavailable params', async () => {
      await usersRepository.list({ pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 } });

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(methods.limit).not.toHaveBeenCalled();
      expect(methods.offset).not.toHaveBeenCalled();
    });
  });

  describe('count', () => {
    it('fetches based on available params', async () => {
      const userIds = ['user-1', 'user-2'];

      await usersRepository.count({ filters: { userIds } });

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(and(inArray(users.id, userIds)));
    });

    it('fetch based on unavailable params', async () => {
      await usersRepository.count();

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(undefined);
    });
  });

  describe('findByExternalId', () => {
    it('finds the user who holds the subject', async () => {
      methods.limit.mockResolvedValueOnce([{ id: 'user-1' }]);

      expect(await usersRepository.findByExternalId('oid-1')).toEqual({ id: 'user-1' });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(users.externalId, 'oid-1'));
    });

    it('returns null when nobody holds it', async () => {
      methods.limit.mockResolvedValueOnce([]);

      expect(await usersRepository.findByExternalId('oid-1')).toBeNull();
    });
  });

  describe('setExternalId', () => {
    it('stores the subject on the user', async () => {
      await usersRepository.setExternalId('user-1', 'oid-1');

      expect(methods.set).toHaveBeenCalledExactlyOnceWith({ externalId: 'oid-1' });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(users.id, 'user-1'));
    });
  });

  describe('isDeactivated', () => {
    it.each([
      [[{ deactivatedAt: new Date() }], true],
      [[{ deactivatedAt: null }], false],
      [[], false],
    ])('reads deactivated_at of the user (%o)', async (rows, expected) => {
      methods.limit.mockResolvedValueOnce(rows);

      expect(await usersRepository.isDeactivated('user-1')).toBe(expected);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(users.id, 'user-1'));
    });
  });

  describe('setDeactivated', () => {
    const user = { id: 'user-1', email: 'ada@example.com' };

    it('deactivates only a user who is active, and returns them', async () => {
      methods.returning.mockResolvedValueOnce([user]);

      expect(await usersRepository.setDeactivated('user-1', true)).toEqual(user);
      expect(methods.set).toHaveBeenCalledExactlyOnceWith({ deactivatedAt: sql`now()` });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(and(eq(users.id, 'user-1'), isNull(users.deactivatedAt)));
    });

    it('reactivates only a user who is deactivated', async () => {
      methods.returning.mockResolvedValueOnce([user]);

      await usersRepository.setDeactivated('user-1', false);

      expect(methods.set).toHaveBeenCalledExactlyOnceWith({ deactivatedAt: null });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(eq(users.id, 'user-1'), isNotNull(users.deactivatedAt)),
      );
    });

    it('returns null when the user already had that state', async () => {
      methods.returning.mockResolvedValueOnce([]);

      expect(await usersRepository.setDeactivated('user-1', true)).toBeNull();
    });
  });
});
