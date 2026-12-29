// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { mockRepositories, mockServices } from '../../test/testUtils.js';
import type { Services } from '../../types/services.js';

import { createWithTransaction } from '../withTransaction.js';
import type { Repositories } from 'utils/createRepositories.js';
import mockDb from 'test/mockDb.js';
import { ActionType, SubjectType } from 'shared-types';

describe('createWithTransaction', () => {
  it('runs the callback inside a transaction and returns its result', async () => {
    const [db] = mockDb();
    const withTransaction = createWithTransaction(db);

    const result = await withTransaction(async (repositories, services) => {
      const segment = {
        updatedAt: new Date(),
        applicationId: 'application-id',
        createdAt: new Date(),
        deletedAt: null,
        id: 'segment-1',
        description: 'segment',
        key: 'segment-key',
      };
      Object.keys(mockRepositories).forEach((key) => {
        expect(repositories[key as keyof Repositories]).toBeDefined();
      });
      Object.keys(mockServices).forEach((key) => {
        expect(services[key as keyof Services]).toBeDefined();
      });

      vi.spyOn(repositories.teamsRepository, 'addMember').mockResolvedValue({
        createdAt: new Date(),
        id: 'member-id',
        teamId: 'team-id',
        userId: 'user-id',
        membershipKey: 'key',
        provisioned: false,
      });
      vi.spyOn(services.authorizationService, 'assertCanWrite').mockResolvedValue(undefined);
      vi.spyOn(repositories.logsRepository, 'create').mockResolvedValue({
        action: ActionType.Create,
        actorId: 'actor-1',
        applicationId: segment.applicationId,
        createdAt: new Date(),
        environmentId: 'environment-id',
        id: 'log-id',
        newData: segment,
        oldData: null,
        subjectId: segment.id,
        subjectKey: segment.key,
        subjectType: SubjectType.Segment,
      });
      vi.spyOn(repositories.segmentsRepository, 'findByKey').mockResolvedValue(null);
      vi.spyOn(repositories.segmentsRepository, 'create').mockResolvedValue(segment);

      await services.teamsService.addMembers('team-1', ['user-1'], 'actor-1');
      await services.segmentsService.createSegment(
        { applicationId: 'app-1', key: 'segment-1', description: 'Test segment' },
        'actor-1',
      );

      return 'ok';
    });

    expect(result).toBe('ok');
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('propagates errors thrown inside the callback (rolls the tx back)', async () => {
    const [db] = mockDb();
    const withTransaction = createWithTransaction(db);

    await expect(
      withTransaction(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
