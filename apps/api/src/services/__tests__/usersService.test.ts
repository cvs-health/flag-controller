// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionType, SubjectType } from 'shared-types';

import type { UsersService } from '../usersService.js';
import { ColumnSortingDirection } from '../../types/common.js';
import { createServiceWithMocks, mockRepositories } from 'test/testUtils.js';

describe('createUsersService', () => {
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = createServiceWithMocks.users;
  });

  it('lists users with pagination and sorting', async () => {
    const users = [
      {
        id: 'user-1',
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        emailVerified: true,
        image: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-02T00:00:00.000Z'),
      },
    ];

    vi.mocked(mockRepositories.usersRepository.list).mockResolvedValue(users);
    vi.mocked(mockRepositories.usersRepository.count).mockResolvedValue(5);

    const result = await service.listUsers({
      pagination: { page: 2, rows: 10 },
      sort: { field: 'name', direction: ColumnSortingDirection.ASC },
    });

    expect(mockRepositories.usersRepository.list).toHaveBeenCalledExactlyOnceWith({
      pagination: { limit: 10, offset: 10 },
      sort: { field: 'name', direction: ColumnSortingDirection.ASC },
    });
    expect(mockRepositories.usersRepository.count).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(result).toEqual({
      data: users,
      metadata: {
        page: 2,
        records: 1,
        rows: 10,
        totalPages: 1,
        totalRecords: 5,
      },
    });
  });

  it('finds a user by external id', async () => {
    vi.mocked(mockRepositories.usersRepository.findByExternalId).mockResolvedValue({ id: 'user-1' });

    expect(await service.findByExternalId('oid-1')).toEqual({ id: 'user-1' });
    expect(mockRepositories.usersRepository.findByExternalId).toHaveBeenCalledExactlyOnceWith('oid-1');
  });

  it('stores an external id', async () => {
    await service.setExternalId('user-1', 'oid-1');

    expect(mockRepositories.usersRepository.setExternalId).toHaveBeenCalledExactlyOnceWith('user-1', 'oid-1');
  });

  it('audits a provisioned user', async () => {
    await service.logProvisioned({ id: 'user-1', email: 'ada@example.com' }, 'system:scim:entra');

    expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith({
      action: ActionType.Create,
      actorId: 'system:scim:entra',
      applicationId: null,
      newData: { email: 'ada@example.com' },
      oldData: null,
      subjectId: 'user-1',
      subjectKey: 'ada@example.com',
      subjectType: SubjectType.User,
    });
  });

  describe('setActive', () => {
    const user = { id: 'user-1', email: 'ada@example.com' };

    it.each([
      [false, ActionType.Disable],
      [true, ActionType.Enable],
    ])('sets active=%s and audits it as %s', async (active, action) => {
      vi.mocked(mockRepositories.usersRepository.setDeactivated).mockResolvedValue(user);

      await service.setActive('user-1', active, 'system:scim:entra');

      expect(mockRepositories.usersRepository.setDeactivated).toHaveBeenCalledExactlyOnceWith('user-1', !active);
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith({
        action,
        actorId: 'system:scim:entra',
        applicationId: null,
        newData: { active },
        oldData: { active: !active },
        subjectId: 'user-1',
        subjectKey: 'ada@example.com',
        subjectType: SubjectType.User,
      });
    });

    it('writes no audit row when the user already had that state', async () => {
      vi.mocked(mockRepositories.usersRepository.setDeactivated).mockResolvedValue(null);

      await service.setActive('user-1', true, 'system:scim:entra');

      expect(mockRepositories.logsRepository.create).not.toHaveBeenCalled();
    });
  });
});
