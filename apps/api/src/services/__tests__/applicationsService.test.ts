// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApplicationsService, planRow } from '../applicationsService.js';
import { ColumnSortingDirection } from '../../types/common.js';
import { PAGINATION_NO_LIMIT } from '../../constants/pagination.js';
import { ConflictError, NotFoundError } from '../../errors/AppError.js';
import { ForbiddenError } from '../../errors/AppError.js';
import {
  createServicesWithModes,
  createServiceWithMocks,
  mockAssertCanWrite,
  mockRepositories,
  notAMemberError,
} from 'test/testUtils.js';
import { user } from 'test/setup.js';
import { EnvironmentKey, ErrorCode, FeatureFlagType, IDENTITY_MANAGED_DETAILS } from 'shared-types';

describe('createApplicationsService', () => {
  let service: ApplicationsService;

  const mockApplication = {
    createdAt: new Date('2024-01-01T00:00:00Z'),
    deletedAt: null,
    description: 'A test application',
    externalId: null,
    id: 'app-1',
    name: 'test-app',
    teamId: 'team-1',
    teamName: 'team-name',
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  };

  beforeEach(() => {
    service = createServiceWithMocks.applications;
  });

  describe('create', () => {
    it('creates the application with both environments and audits it', async () => {
      vi.mocked(mockRepositories.applicationsRepository.createMany).mockResolvedValue([mockApplication]);

      const input = { name: 'test-app', description: 'A test application', teamId: 'team-1' };
      const result = await service.createApplication(input, user.id);

      expect(result).toEqual(mockApplication);
      expect(mockRepositories.applicationsRepository.createMany).toHaveBeenCalledExactlyOnceWith([input]);
      expect(mockRepositories.environmentsRepository.createMany).toHaveBeenCalledExactlyOnceWith([
        { applicationId: 'app-1', key: EnvironmentKey.Development },
        { applicationId: 'app-1', key: EnvironmentKey.Production },
      ]);
      expect(mockRepositories.logsRepository.createMany).toHaveBeenCalledExactlyOnceWith([
        expect.objectContaining({ actorId: user.id, newData: mockApplication, oldData: null, subjectId: 'app-1' }),
      ]);
    });

    it('passes on the conflict for a taken name', async () => {
      const conflict = new ConflictError({ message: 'Application with this name already exists' });
      vi.mocked(mockRepositories.applicationsRepository.createMany).mockRejectedValue(conflict);

      await expect(service.createApplication({ name: 'test-app', teamId: 'team-1' }, user.id)).rejects.toBe(conflict);
      expect(mockRepositories.environmentsRepository.createMany).not.toHaveBeenCalled();
    });
  });

  describe('findById', () => {
    it('should return application', async () => {
      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(mockApplication);

      const result = await service.findById('app-1');

      expect(result).toEqual(mockApplication);
      expect(mockRepositories.applicationsRepository.findById).toHaveBeenCalledWith('app-1');
    });

    it('should throw NotFoundError when not found', async () => {
      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(null);

      await expect(service.findById('non-existent')).rejects.toThrow(NotFoundError);
    });
  });

  describe('getApplicationByName', () => {
    it('should return application when found', async () => {
      vi.mocked(mockRepositories.applicationsRepository.getByName).mockResolvedValue(mockApplication);

      const result = await service.getApplicationByName(mockApplication.name);

      expect(result).toEqual(mockApplication);
      expect(mockRepositories.applicationsRepository.getByName).toHaveBeenCalledExactlyOnceWith(mockApplication.name);
    });
  });

  describe('updateApplication', () => {
    it('should update and return the application', async () => {
      const updated = { ...mockApplication, description: 'Updated' };
      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(mockApplication);
      vi.mocked(mockRepositories.applicationsRepository.updateById).mockResolvedValue(updated);

      const result = await service.updateApplication('app-1', { description: 'Updated' }, user.id);

      expect(result).toEqual(updated);
      expect(mockRepositories.applicationsRepository.updateById).toHaveBeenCalledWith('app-1', {
        description: 'Updated',
      });
    });

    it('should throw NotFoundError when application does not exist', async () => {
      vi.mocked(mockRepositories.applicationsRepository.updateById).mockResolvedValue(null);

      await expect(service.updateApplication('non-existent', { description: 'Updated' }, user.id)).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('deleteApplication', () => {
    it('soft deletes all application-owned resources and records their pre-delete state', async () => {
      const environment = {
        applicationId: 'app-1',
        createdAt: new Date('2024-01-01T00:00:00Z'),
        id: 'environment-1',
        key: EnvironmentKey.Development,
        updatedAt: new Date('2024-01-01T00:00:00Z'),
      };
      const archivedFeatureFlag = {
        applicationId: 'app-1',
        applicationName: 'test-app',
        archived: true,
        createdAt: new Date('2024-01-01T00:00:00Z'),
        deletedAt: null,
        description: 'An archived feature flag',
        id: 'flag-1',
        key: 'archived-flag',
        type: FeatureFlagType.Boolean,
        updatedAt: new Date('2024-01-01T00:00:00Z'),
      };
      const segment = {
        applicationId: 'app-1',
        applicationName: 'test-app',
        createdAt: new Date('2024-01-01T00:00:00Z'),
        deletedAt: null,
        description: 'A test segment',
        id: 'segment-1',
        key: 'segment-1',
        updatedAt: new Date('2024-01-01T00:00:00Z'),
      };
      const rule = {
        conditions: [],
        createdAt: new Date('2024-01-01T00:00:00Z'),
        deletedAt: null,
        environmentId: environment.id,
        flagId: null,
        flagKey: null,
        id: 'rule-1',
        key: 'rule-1',
        orderPosition: 0,
        segmentId: segment.id,
        segmentKey: segment.key,
        serveFractional: null,
        serveFractionalId: null,
        serveVariationId: null,
        serveVariationKey: null,
        updatedAt: new Date('2024-01-01T00:00:00Z'),
      };

      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(mockApplication);
      vi.mocked(mockRepositories.environmentsRepository.list).mockResolvedValue([environment]);
      vi.mocked(mockRepositories.featureFlagsRepository.list).mockResolvedValue([archivedFeatureFlag]);
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([rule]);
      vi.mocked(mockRepositories.segmentsRepository.list).mockResolvedValue([segment]);
      vi.mocked(mockRepositories.featureFlagsRepository.softDeleteMany).mockResolvedValue([archivedFeatureFlag]);
      vi.mocked(mockRepositories.rulesRepository.softDeleteMany).mockResolvedValue([rule]);
      vi.mocked(mockRepositories.segmentsRepository.softDeleteMany).mockResolvedValue([segment]);
      vi.mocked(mockRepositories.applicationsRepository.softDeleteById).mockResolvedValue(mockApplication);

      await service.deleteApplication('app-1', user.id);

      expect(mockRepositories.featureFlagsRepository.list).toHaveBeenCalledExactlyOnceWith({
        filters: { applicationIds: ['app-1'], include: { archived: true } },
        pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
      });
      expect(mockRepositories.rulesRepository.list).toHaveBeenCalledExactlyOnceWith({
        filters: { environmentIds: [environment.id] },
        pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
      });
      expect(mockRepositories.rulesRepository.softDeleteMany).toHaveBeenCalledExactlyOnceWith([rule.id]);
      expect(mockRepositories.applicationsRepository.softDeleteById).toHaveBeenCalledExactlyOnceWith('app-1');
      expect(mockRepositories.logsRepository.createMany).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ environmentId: environment.id, oldData: rule, subjectId: rule.id }),
          expect.objectContaining({ oldData: archivedFeatureFlag, subjectId: archivedFeatureFlag.id }),
        ]),
      );
    });
  });

  describe('listApplications', () => {
    it('fetches based on available params', async () => {
      const team = { id: '123', name: 'my-team', organizationId: 'org-1' };
      const teamsResult = [team];
      const applicationsResult = [mockApplication];
      const countResult = 1;

      vi.mocked(mockRepositories.teamsRepository.list).mockResolvedValue(teamsResult);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue(applicationsResult);
      vi.mocked(mockRepositories.applicationsRepository.count).mockResolvedValue(countResult);

      const result = await service.listApplications({
        pagination: { page: 1, rows: 10 },
        with: { teams: true },
        sort: { field: 'updatedAt', direction: ColumnSortingDirection.ASC },
      });

      expect(result).toEqual({
        data: applicationsResult,
        metadata: {
          page: 1,
          records: 1,
          rows: 10,
          totalPages: 1,
          totalRecords: 1,
        },
      });
    });

    it('returns early if no applications', async () => {
      const countResult = 0;

      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.applicationsRepository.count).mockResolvedValue(countResult);

      const result = await service.listApplications({
        pagination: { page: 1, rows: 10 },
        with: { teams: true },
        sort: { field: 'updatedAt', direction: ColumnSortingDirection.ASC },
      });

      expect(result).toEqual({
        data: [],
        metadata: {
          page: 1,
          records: 0,
          rows: 10,
          totalPages: 0,
          totalRecords: 0,
        },
      });
    });

    it('returns applications with no teams', async () => {
      const applicationsResult = [mockApplication];
      const countResult = 1;

      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue(applicationsResult);
      vi.mocked(mockRepositories.applicationsRepository.count).mockResolvedValue(countResult);

      const result = await service.listApplications({
        pagination: { page: 1, rows: 10 },
        sort: { field: 'updatedAt', direction: ColumnSortingDirection.ASC },
      });

      expect(result).toEqual({
        data: applicationsResult,
        metadata: {
          page: 1,
          records: 1,
          rows: 10,
          totalPages: 1,
          totalRecords: 1,
        },
      });
    });
  });

  describe('authorization', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      mockAssertCanWrite.mockRejectedValue(notAMemberError());
    });

    afterEach(() => {
      mockAssertCanWrite.mockReset();
    });

    describe('createApplication', () => {
      it('authorizes on the target team before writing', async () => {
        await expect(service.createApplication({ name: 'x', teamId: 'team-1' }, 'user-1')).rejects.toBeInstanceOf(
          ForbiddenError,
        );
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'team', 'team-1');
        expect(mockRepositories.applicationsRepository.createMany).not.toHaveBeenCalled();
      });
    });

    describe('updateApplication', () => {
      it('authorizes on the application before writing', async () => {
        await expect(service.updateApplication('app-1', { description: 'x' }, 'user-1')).rejects.toBeInstanceOf(
          ForbiddenError,
        );
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'application', 'app-1');
        expect(mockRepositories.applicationsRepository.updateById).not.toHaveBeenCalled();
      });
    });

    describe('deleteApplication', () => {
      it('authorizes on the application before writing', async () => {
        await expect(service.deleteApplication('app-1', 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'application', 'app-1');
        expect(mockRepositories.applicationsRepository.softDeleteById).not.toHaveBeenCalled();
        expect(mockRepositories.applicationsRepository.hardDeleteById).not.toHaveBeenCalled();
      });
    });
  });

  describe('with IDENTITY_APPLICATIONS_MODE=external', () => {
    const { applications } = createServicesWithModes({ applications: 'external' });
    const input = { name: 'checkout-web', description: 'Checkout storefront', teamId: 'team-1' };

    it.each([
      [
        'createApplication',
        () => applications.createApplication(input, user.id),
        mockRepositories.applicationsRepository.createMany,
      ],
      [
        'deleteApplication',
        () => applications.deleteApplication(mockApplication.id, user.id),
        mockRepositories.applicationsRepository.softDeleteById,
      ],
    ])('refuses %s before writing', async (_, call, write) => {
      await expect(call()).rejects.toMatchObject({
        code: ErrorCode.IdentityManaged,
        status: 403,
        detail: IDENTITY_MANAGED_DETAILS.applications,
      });
      expect(write).not.toHaveBeenCalled();
    });

    it('refuses a caller without access as Forbidden first', async () => {
      mockAssertCanWrite.mockRejectedValueOnce(notAMemberError());

      await expect(applications.createApplication(input, user.id)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('lets a team member edit the description, with the team named in the audit row', async () => {
      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(mockApplication);
      vi.mocked(mockRepositories.applicationsRepository.updateById).mockResolvedValue(mockApplication);

      await applications.updateApplication(mockApplication.id, { description: 'Edited' }, user.id);

      expect(mockAssertCanWrite).toHaveBeenCalledWith(user.id, 'application', mockApplication.id);
      expect(mockRepositories.applicationsRepository.updateById).toHaveBeenCalledExactlyOnceWith(mockApplication.id, {
        description: 'Edited',
      });
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ newData: expect.objectContaining({ teamName: 'team-name' }) }),
      );
    });
  });

  const synced = {
    createdAt: new Date('2024-01-01T00:00:00Z'),
    deletedAt: null as Date | null,
    description: null as string | null,
    externalId: 'A-1' as string | null,
    id: 'app-1',
    name: 'checkout-web',
    teamId: 'team-1',
    teamName: 'storefront' as string | null,
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  };
  const row = (overrides: Partial<typeof synced> = {}) => ({ ...synced, ...overrides });
  const sent = { externalId: 'A-1', name: 'checkout-web', teamExternalId: '4182', description: 'Checkout' };

  describe('planRow', () => {
    const none = new Set<string>();
    const taken = new Set(['checkout-web']);
    const unchanged = { result: 'unchanged' };
    const skipped = (reason: string) => ({ result: 'skipped', reason });
    const updated = (changes: object) => ({ result: 'updated', changes });

    it.each([
      ['creates a new application', undefined, 'team-1', none, { result: 'created', teamId: 'team-1' }],
      ['skips a new name another application has', undefined, 'team-1', taken, skipped('name_taken')],
      ['skips a new application without its team', undefined, undefined, none, skipped('team_missing')],
      ['moves an application', row({ description: 'Checkout' }), 'team-2', none, updated({ teamId: 'team-2' })],
      ['fills an empty description', row(), 'team-1', none, updated({ description: 'Checkout' })],
      ['keeps a description set in Flag Controller', row({ description: 'Edited' }), 'team-1', none, unchanged],
      ['skips a renamed application', row({ name: 'old' }), 'team-2', none, skipped('name_changed')],
      ['reports name_changed before team_missing', row({ name: 'old' }), undefined, none, skipped('name_changed')],
      ['stays deleted, before any skip', row({ name: 'old', deletedAt: new Date() }), undefined, none, unchanged],
      ['does not count its own name as taken', row({ description: 'Checkout' }), 'team-1', taken, unchanged],
    ])('%s', (_, current, teamId, takenNames, plan) => {
      expect(planRow(sent, current, teamId, takenNames)).toEqual(plan);
    });

    it.each(['Not_Valid', 'a'.repeat(51), 'nul-\u0000'])('skips the invalid new name %j', (name) => {
      expect(planRow({ ...sent, name }, undefined, 'team-1', none)).toEqual(skipped('name_invalid'));
    });

    it('keeps an existing name the current rules would refuse', () => {
      const legacy = row({ name: 'a'.repeat(51), description: 'x' });

      expect(planRow({ ...sent, name: legacy.name }, legacy, 'team-1', none)).toEqual(unchanged);
    });
  });

  describe('syncApplications', () => {
    const { applications } = createServicesWithModes({ applications: 'external' });
    const team = { id: 'team-1', externalId: '4182' as string | null, name: 'storefront' };

    function given({ existing = [] as (typeof synced)[], teams = [team] }) {
      vi.mocked(mockRepositories.applicationsRepository.listByExternalIdsOrNames).mockResolvedValue(existing);
      vi.mocked(mockRepositories.teamsRepository.listWithScimGroupByExternalIds).mockResolvedValue(teams);
      vi.mocked(mockRepositories.applicationsRepository.createMany).mockImplementation(async (payloads) =>
        payloads.map((payload) =>
          row({ ...payload, id: `new-${payload.externalId}`, description: payload.description ?? null }),
        ),
      );
      vi.mocked(mockRepositories.applicationsRepository.updateById).mockImplementation(async (id, changes) =>
        row({ ...existing.find((app) => app.id === id), ...changes }),
      );
    }

    const sync = (rows: (typeof sent)[]) =>
      applications.syncApplications({ source: 'app-registry', applications: rows, dryRun: false });

    it('refuses with APPLICATIONS_MODE_LOCAL and reads nothing when applications are local', async () => {
      await expect(
        createServiceWithMocks.applications.syncApplications({ source: 's', applications: [sent], dryRun: false }),
      ).rejects.toMatchObject({ code: ErrorCode.ApplicationsModeLocal, status: 409 });
      expect(mockRepositories.applicationsRepository.listByExternalIdsOrNames).not.toHaveBeenCalled();
    });

    it('refuses a repeated externalId with 400 before reading anything', async () => {
      await expect(sync([sent, { ...sent, name: 'other-web' }])).rejects.toMatchObject({
        status: 400,
        errors: [{ field: 'applications.1.externalId', code: 'DUPLICATE' }],
      });
      expect(mockRepositories.applicationsRepository.lockSync).not.toHaveBeenCalled();
      expect(mockRepositories.applicationsRepository.listByExternalIdsOrNames).not.toHaveBeenCalled();
    });

    it('locks, then reads every match in one query, and looks up only valid names', async () => {
      given({});

      await sync([sent, { ...sent, externalId: 'A-2', name: 'Not_Valid' }]);

      expect(mockRepositories.applicationsRepository.lockSync).toHaveBeenCalledBefore(
        vi.mocked(mockRepositories.applicationsRepository.listByExternalIdsOrNames),
      );
      expect(mockRepositories.applicationsRepository.listByExternalIdsOrNames).toHaveBeenCalledExactlyOnceWith(
        ['A-1', 'A-2'],
        ['checkout-web'],
      );
      expect(mockRepositories.teamsRepository.listWithScimGroupByExternalIds).toHaveBeenCalledExactlyOnceWith([
        '4182',
        '4182',
      ]);
    });

    it('creates new applications with environments and audit rows from the sync actor', async () => {
      given({});

      const result = await sync([sent, { ...sent, externalId: 'A-2', name: 'cart-web' }]);

      expect(result).toEqual({
        dryRun: false,
        counts: { created: 2, updated: 0, unchanged: 0, skipped: 0 },
        results: [
          { externalId: 'A-1', result: 'created' },
          { externalId: 'A-2', result: 'created' },
        ],
      });
      expect(mockRepositories.applicationsRepository.createMany).toHaveBeenCalledExactlyOnceWith([
        { externalId: 'A-1', name: 'checkout-web', teamId: 'team-1', description: 'Checkout' },
        { externalId: 'A-2', name: 'cart-web', teamId: 'team-1', description: 'Checkout' },
      ]);
      expect(vi.mocked(mockRepositories.environmentsRepository.createMany).mock.calls[0]?.[0]).toHaveLength(4);
      expect(mockRepositories.logsRepository.createMany).toHaveBeenCalledExactlyOnceWith([
        expect.objectContaining({ action: 'create', actorId: 'system:sync:app-registry', subjectKey: 'checkout-web' }),
        expect.objectContaining({ action: 'create', actorId: 'system:sync:app-registry', subjectKey: 'cart-web' }),
      ]);
    });

    it('creates in batches of 1,000', async () => {
      given({});

      await sync(
        Array.from({ length: 1001 }, (_, index) => ({ ...sent, externalId: `A-${index}`, name: `app-${index}` })),
      );

      expect(
        vi.mocked(mockRepositories.applicationsRepository.createMany).mock.calls.map(([payloads]) => payloads.length),
      ).toEqual([1000, 1]);
      expect(mockRepositories.logsRepository.createMany).toHaveBeenCalledTimes(2);
    });

    it('skips the second of two new rows with the same name', async () => {
      given({});

      const result = await sync([sent, { ...sent, externalId: 'A-2' }]);

      expect(result.results).toEqual([
        { externalId: 'A-1', result: 'created' },
        { externalId: 'A-2', result: 'skipped', reason: 'name_taken' },
      ]);
    });

    it('moves an application with one audit row naming the old and new owner', async () => {
      given({
        existing: [row({ description: 'Checkout' })],
        teams: [{ id: 'team-2', externalId: '5555', name: 'payments' }],
      });

      const result = await sync([{ ...sent, teamExternalId: '5555' }]);

      expect(result.results).toEqual([{ externalId: 'A-1', result: 'updated' }]);
      expect(mockRepositories.applicationsRepository.updateById).toHaveBeenCalledExactlyOnceWith('app-1', {
        teamId: 'team-2',
      });
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          action: 'edit',
          oldData: expect.objectContaining({ teamId: 'team-1', teamName: 'storefront' }),
          newData: expect.objectContaining({ teamId: 'team-2', teamName: 'payments' }),
        }),
      );
      expect(mockRepositories.applicationsRepository.createMany).not.toHaveBeenCalled();
    });
  });
});
