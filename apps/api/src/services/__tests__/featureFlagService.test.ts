// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ActionType,
  Clause,
  EnvironmentKey,
  FeatureFlagType,
  FractionalType,
  LOCAL_IDENTITY_MODES,
  Operator,
  RuleConditionType,
  RulesServeAction,
  RuleServeType,
  SubjectType,
} from 'shared-types';
import { PAGINATION_NO_LIMIT } from '../../constants/pagination.js';
import { ColumnSortingDirection } from '../../types/common.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError.js';
import createFeatureFlagService, {
  type CreateFeatureFlagPayload,
  type FeatureFlagService,
} from 'services/featureFlagService.js';
import {
  createServiceWithMocks,
  mockAssertCanWrite,
  mockRepositories,
  mockServices,
  notAMemberError,
} from 'test/testUtils.js';

const applicationId = 'app-1';
const environmentKey = EnvironmentKey.Development;
const featureFlagKey = 'flag-key';
const actorId = 'user-1';

const baseApplication = {
  createdAt: new Date('2024-01-01T00:00:00Z'),
  deletedAt: null,
  description: 'app description',
  id: applicationId,
  name: 'test-app',
  teamId: 'team-1',
  teamName: 'Test Team',
  updatedAt: new Date('2024-01-01T00:00:00Z'),
};

const baseEnvironment = {
  id: 'env-1',
  applicationId,
  key: environmentKey,
  createdAt: new Date('2024-01-01T00:00:00Z'),
  updatedAt: new Date('2024-01-01T00:00:00Z'),
};

const baseFlag = {
  applicationId,
  applicationName: baseApplication.name,
  archived: false,
  createdAt: new Date('2024-01-01T00:00:00Z'),
  deletedAt: null,
  description: 'feature flag description',
  id: 'flag-1',
  key: featureFlagKey,
  type: FeatureFlagType.Boolean,
  updatedAt: new Date('2024-01-01T00:00:00Z'),
};

const baseFlagEnvironment = {
  createdAt: new Date('2024-01-01T00:00:00Z'),
  defaultServeId: 'variation-on-id',
  defaultServeKey: 'on',
  enabled: true,
  environmentId: baseEnvironment.id,
  environmentKey: baseEnvironment.key,
  flag: {
    key: baseFlag.key,
    applicationId: baseApplication.id,
  },
  flagId: baseFlag.id,
  updatedAt: new Date('2024-01-01T00:00:00Z'),
};

const baseVariationOn = {
  id: 'variation-on-id',
  flagId: baseFlag.id,
  key: 'on',
  value: true,
  createdAt: new Date('2024-01-01T00:00:00Z'),
  updatedAt: new Date('2024-01-01T00:00:00Z'),
  deletedAt: null,
};

const baseVariationOff = {
  id: 'variation-off-id',
  flagId: baseFlag.id,
  key: 'off',
  value: false,
  createdAt: new Date('2024-01-01T00:00:00Z'),
  updatedAt: new Date('2024-01-01T00:00:00Z'),
  deletedAt: null,
};

describe('featureFlagService', () => {
  let service: FeatureFlagService;

  beforeEach(() => {
    service = createServiceWithMocks.featureFlag;
  });

  describe('createFeatureFlag', () => {
    const createPayload = {
      actorId,
      applicationId,
      defaultVariationKey: 'on',
      description: 'new feature flag',
      enabled: true,
      key: 'new-flag',
      type: FeatureFlagType.Boolean,
      variations: {
        on: true,
        off: false,
      },
    };

    it('creates the flag and variations, provisions flag environments, and writes logs', async () => {
      const createdFlag = { ...baseFlag, id: 'flag-2', key: 'new-flag', description: createPayload.description };
      const createdVariationOn = { ...baseVariationOn, flagId: createdFlag.id };
      const createdVariationOff = { ...baseVariationOff, flagId: createdFlag.id };
      const otherEnvironment = { ...baseEnvironment, id: 'env-2', key: EnvironmentKey.Production };

      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(baseApplication);
      vi.mocked(mockRepositories.featureFlagsRepository.create).mockResolvedValue(createdFlag);
      vi.mocked(mockRepositories.flagVariationsRepository.create)
        .mockResolvedValueOnce(createdVariationOn)
        .mockResolvedValueOnce(createdVariationOff);
      const flagEnvironments = [
        {
          ...baseFlagEnvironment,
          flagId: createdFlag.id,
          defaultServeId: createdVariationOn.id,
          defaultServeKey: createdVariationOn.key,
        },
        {
          ...baseFlagEnvironment,
          flagId: createdFlag.id,
          environmentId: otherEnvironment.id,
          defaultServeId: createdVariationOn.id,
          defaultServeKey: createdVariationOn.key,
        },
      ];
      vi.mocked(mockServices.flagEnvironmentsService.provisionForFlag).mockResolvedValue(flagEnvironments);
      vi.mocked(mockRepositories.logsRepository.create).mockResolvedValue({
        id: 'log-1',
        actorId,
        action: ActionType.Create,
        applicationId,
        environmentId: baseEnvironment.id,
        subjectId: createdFlag.id,
        subjectKey: createdFlag.key,
        subjectType: SubjectType.FeatureFlag,
        createdAt: new Date('2024-01-01T00:00:00Z'),
        oldData: null,
        newData: createdFlag,
      });

      const result = await service.createFeatureFlag(createPayload);

      expect(result).toEqual(createdFlag);
      expect(mockRepositories.applicationsRepository.findById).toHaveBeenCalledExactlyOnceWith(applicationId);
      expect(mockRepositories.featureFlagsRepository.create).toHaveBeenCalledExactlyOnceWith({
        applicationId,
        description: createPayload.description,
        key: createPayload.key,
        type: createPayload.type,
      });

      expect(mockRepositories.flagVariationsRepository.create).toHaveBeenCalledTimes(2);
      expect(mockServices.flagEnvironmentsService.provisionForFlag).toHaveBeenCalledExactlyOnceWith(
        {
          applicationId,
          defaultServeId: createdVariationOn.id,
          enabled: createPayload.enabled,
          flagId: createdFlag.id,
        },
        mockRepositories,
      );
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledTimes(5);
      for (const flagEnvironment of flagEnvironments) {
        expect(mockRepositories.logsRepository.create).toHaveBeenCalledWith(
          expect.objectContaining({
            environmentId: flagEnvironment.environmentId,
            newData: flagEnvironment,
            subjectType: SubjectType.FeatureFlagEnvironment,
          }),
        );
      }
    });

    it('throws ValidationError when variations is empty', async () => {
      await expect(service.createFeatureFlag({ ...createPayload, variations: {} })).rejects.toThrow(ValidationError);
    });

    it('throws ValidationError when object flag variations are not objects', async () => {
      await expect(
        service.createFeatureFlag({
          ...createPayload,
          type: FeatureFlagType.Object,
          variations: { on: 'not-json', off: {} },
        }),
      ).rejects.toThrow(ValidationError);

      expect(mockRepositories.featureFlagsRepository.create).not.toHaveBeenCalled();
    });

    it('throws ValidationError when defaultVariationKey is not present in variations', async () => {
      await expect(service.createFeatureFlag({ ...createPayload, defaultVariationKey: 'missing' })).rejects.toThrow(
        ValidationError,
      );
    });

    it('throws NotFoundError when application does not exist', async () => {
      vi.mocked(mockRepositories.applicationsRepository.findById).mockResolvedValue(null);

      await expect(service.createFeatureFlag(createPayload)).rejects.toThrow(NotFoundError);
    });
  });

  describe('duplicateFeatureFlag', () => {
    const targetFlag = { ...baseFlag, id: 'flag-2' };
    const targetVariationOn = { ...baseVariationOn, id: 'target-on', flagId: targetFlag.id };
    const targetVariationOff = { ...baseVariationOff, id: 'target-off', flagId: targetFlag.id };
    const rule = {
      id: 'rule-1',
      key: 'rule',
      flagId: baseFlag.id,
      flagKey: baseFlag.key,
      segmentId: null,
      segmentKey: null,
      environmentId: baseEnvironment.id,
      conditions: [],
      orderPosition: 0,
      serveFractionalId: null,
      serveFractional: null,
      serveVariationId: baseVariationOn.id,
      serveVariationKey: baseVariationOn.key,
      createdAt: new Date('2024-01-01T00:00:00Z'),
      updatedAt: new Date('2024-01-01T00:00:00Z'),
      deletedAt: null,
    };

    beforeEach(() => {
      vi.resetAllMocks();
      service = createFeatureFlagService({
        repositories: mockRepositories,
        services: mockServices,
        withTransaction: (fn) => fn(mockRepositories, mockServices),
        identityModes: LOCAL_IDENTITY_MODES,
      });
      vi.mocked(mockRepositories.featureFlagsRepository.getById).mockResolvedValue(baseFlag);
      vi.mocked(mockRepositories.flagVariationsRepository.list).mockResolvedValue([baseVariationOn, baseVariationOff]);
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([baseFlagEnvironment]);
      vi.mocked(mockRepositories.environmentsRepository.list).mockResolvedValue([baseEnvironment]);
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([rule]);
      vi.mocked(mockServices.featureFlagService.createFeatureFlag).mockResolvedValue(targetFlag);
      vi.mocked(mockServices.variationsService.listVariations).mockResolvedValue({
        data: [targetVariationOff, targetVariationOn],
        metadata: { page: 1, records: 2, rows: 2, totalPages: 1, totalRecords: 2 },
      });
      vi.mocked(mockServices.rulesService.createMany).mockResolvedValue([]);
    });

    it('preserves different environment defaults when copying within the same application', async () => {
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([
        baseFlagEnvironment,
        {
          ...baseFlagEnvironment,
          environmentId: 'env-2',
          environmentKey: EnvironmentKey.Production,
          defaultServeId: baseVariationOff.id,
          defaultServeKey: baseVariationOff.key,
        },
      ]);

      const result = await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
        actorId,
      );

      expect(result).toEqual(targetFlag);
      expect(mockServices.featureFlagService.createFeatureFlag).toHaveBeenCalledWith(
        expect.objectContaining({ defaultVariationKey: 'on', enabled: false }),
      );
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenCalledTimes(2);
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenNthCalledWith(
        1,
        targetFlag.id,
        baseEnvironment.id,
        { defaultServeId: targetVariationOn.id },
        actorId,
      );
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenNthCalledWith(
        2,
        targetFlag.id,
        'env-2',
        { defaultServeId: targetVariationOff.id },
        actorId,
      );
    });

    it('matches environment defaults by key when copying to another application', async () => {
      const sourceProduction = { ...baseEnvironment, id: 'source-prod', key: EnvironmentKey.Production };
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([
        baseFlagEnvironment,
        {
          ...baseFlagEnvironment,
          environmentId: sourceProduction.id,
          environmentKey: sourceProduction.key,
          defaultServeId: baseVariationOff.id,
          defaultServeKey: baseVariationOff.key,
        },
      ]);
      vi.mocked(mockRepositories.environmentsRepository.list).mockResolvedValue([
        { ...sourceProduction, id: 'target-prod', applicationId: 'target-app' },
        baseEnvironment,
        sourceProduction,
        { ...baseEnvironment, id: 'target-dev', applicationId: 'target-app' },
      ]);

      await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: 'target-app', key: 'copy', description: 'copy' },
        actorId,
      );

      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenCalledTimes(2);
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenCalledWith(
        targetFlag.id,
        'target-dev',
        { defaultServeId: targetVariationOn.id },
        actorId,
      );
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).toHaveBeenCalledWith(
        targetFlag.id,
        'target-prod',
        { defaultServeId: targetVariationOff.id },
        actorId,
      );
    });

    it('rejects a source flag without an environment default', async () => {
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([]);

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source feature flag has no environment with a default variation');
      expect(mockServices.featureFlagService.createFeatureFlag).not.toHaveBeenCalled();
    });

    it('rejects an environment default that has no source variation', async () => {
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([
        { ...baseFlagEnvironment, defaultServeId: 'missing' },
      ]);

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source variation with id of missing has no matching target variation.');
      expect(mockServices.flagEnvironmentsService.updateFlagEnvironment).not.toHaveBeenCalled();
    });

    it('matches variation IDs by key and preserves rules without a variation', async () => {
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([
        rule,
        { ...rule, id: 'rule-2', key: 'fractional', serveVariationId: null, serveVariationKey: null },
      ]);

      await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
        actorId,
      );

      expect(mockServices.rulesService.createMany).toHaveBeenCalledWith(
        [
          expect.objectContaining({ serveVariationId: targetVariationOn.id }),
          expect.objectContaining({ serveVariationId: null }),
        ],
        actorId,
      );
    });

    it('rejects a missing target variation', async () => {
      vi.mocked(mockServices.variationsService.listVariations).mockResolvedValue({
        data: [targetVariationOn],
        metadata: { page: 1, records: 1, rows: 1, totalPages: 1, totalRecords: 1 },
      });

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source variation with key of off has no matching target variation.');
    });

    it('rejects a rule referencing an unknown source variation', async () => {
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([{ ...rule, serveVariationId: 'unknown' }]);

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source variation with id of unknown has no matching target variation.');
    });

    it('includes fractional serve data when the source rule has a fractional', async () => {
      const fractional = {
        id: 'fractional-1',
        type: FractionalType.WeightOnly,
        var: null,
        weights: [[baseVariationOn.id, 100]] as [string, number][],
      };
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([
        {
          ...rule,
          serveVariationId: null,
          serveVariationKey: null,
          serveFractionalId: fractional.id,
          serveFractional: fractional,
        },
      ]);

      await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
        actorId,
      );

      expect(mockServices.rulesService.createMany).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            serve: {
              type: RuleServeType.Fractional,
              action: RulesServeAction.Create,
              value: { type: fractional.type, var: fractional.var, weights: fractional.weights },
            },
          }),
        ],
        actorId,
      );
    });

    it('rejects a missing source fractional', async () => {
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([
        { ...rule, serveFractionalId: 'missing', serveFractional: null },
      ]);

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source fractional with id of missing was not found.');
    });

    it('matches segment IDs by key when copying to another application', async () => {
      const sourceSegments = [
        { ...baseEnvironment, id: 'source-a', key: 'a', description: 'A', deletedAt: null },
        { ...baseEnvironment, id: 'source-b', key: 'b', description: 'B', deletedAt: null },
      ];
      const targetSegments = [
        { ...sourceSegments[1], id: 'target-b', applicationId: 'target-app' },
        { ...sourceSegments[0], id: 'target-a', applicationId: 'target-app' },
      ];
      const conditions = sourceSegments.map((segment) => ({
        type: RuleConditionType.Segment,
        clause: Clause.If,
        operator: Operator.In,
        segmentId: segment.id,
      }));
      vi.mocked(mockRepositories.rulesRepository.list)
        .mockResolvedValueOnce([{ ...rule, conditions }])
        .mockResolvedValueOnce([]);
      vi.mocked(mockRepositories.environmentsRepository.list).mockResolvedValue([
        baseEnvironment,
        { ...baseEnvironment, id: 'target-env', applicationId: 'target-app' },
      ]);
      vi.mocked(mockRepositories.segmentsRepository.list).mockResolvedValue(sourceSegments);
      vi.mocked(mockServices.segmentsService.createManySegments).mockResolvedValue(targetSegments);

      await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: 'target-app', key: 'copy', description: 'copy' },
        actorId,
      );

      expect(mockServices.rulesService.createMany).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            conditions: [
              { ...conditions[0], segmentId: 'target-a' },
              { ...conditions[1], segmentId: 'target-b' },
            ],
          }),
        ],
        actorId,
      );
    });

    it('preserves segment IDs when copying within the same application', async () => {
      const condition = {
        type: RuleConditionType.Segment,
        clause: Clause.If,
        operator: Operator.In,
        segmentId: 'source-segment',
      };
      vi.mocked(mockRepositories.rulesRepository.list).mockResolvedValue([{ ...rule, conditions: [condition] }]);

      await service.duplicateFeatureFlag(
        baseFlag.id,
        { targetApplicationId: applicationId, key: 'copy', description: 'copy' },
        actorId,
      );

      expect(mockServices.segmentsService.createManySegments).not.toHaveBeenCalled();
      expect(mockServices.rulesService.createMany).toHaveBeenCalledWith(
        [expect.objectContaining({ conditions: [condition] })],
        actorId,
      );
    });

    it('rejects a segment condition without a source segment match', async () => {
      vi.mocked(mockRepositories.rulesRepository.list)
        .mockResolvedValueOnce([
          {
            ...rule,
            conditions: [
              { type: RuleConditionType.Segment, clause: Clause.If, operator: Operator.In, segmentId: 'missing' },
            ],
          },
        ])
        .mockResolvedValueOnce([]);
      vi.mocked(mockRepositories.environmentsRepository.list).mockResolvedValue([
        baseEnvironment,
        { ...baseEnvironment, id: 'target-env', applicationId: 'target-app' },
      ]);
      vi.mocked(mockRepositories.segmentsRepository.list).mockResolvedValue([]);

      await expect(
        service.duplicateFeatureFlag(
          baseFlag.id,
          { targetApplicationId: 'target-app', key: 'copy', description: 'copy' },
          actorId,
        ),
      ).rejects.toThrow('Source segment with id of missing has no matching target segment.');
    });
  });

  describe('listFeatureFlags', () => {
    const baseListParams = {
      filters: {},
      pagination: { page: 1, rows: 25 },
      sort: { direction: ColumnSortingDirection.ASC, field: 'key' as const },
    };

    it('returns an empty envelope when no flags match', async () => {
      vi.mocked(mockRepositories.featureFlagsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.featureFlagsRepository.count).mockResolvedValue(0);

      const result = await service.listFeatureFlags(baseListParams);

      expect(result).toEqual({
        data: [],
        metadata: {
          page: 1,
          records: 0,
          rows: 25,
          totalPages: 0,
          totalRecords: 0,
        },
      });
    });

    it('returns plain flags with metadata', async () => {
      vi.mocked(mockRepositories.featureFlagsRepository.list).mockResolvedValue([baseFlag]);
      vi.mocked(mockRepositories.featureFlagsRepository.count).mockResolvedValue(1);

      const result = await service.listFeatureFlags(baseListParams);

      expect(result.data).toEqual([baseFlag]);
      expect(result.metadata).toEqual({
        page: 1,
        records: 1,
        rows: 25,
        totalPages: 1,
        totalRecords: 1,
      });
    });

    it('passes filters, pagination, and sort straight through to the repository', async () => {
      vi.mocked(mockRepositories.featureFlagsRepository.list).mockResolvedValue([baseFlag]);
      vi.mocked(mockRepositories.featureFlagsRepository.count).mockResolvedValue(1);
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([
        {
          createdAt: new Date('2024-01-01T00:00:00Z'),
          defaultServeId: 'serve-id',
          defaultServeKey: 'serve-key',
          enabled: true,
          environmentId: 'environment-id',
          environmentKey: EnvironmentKey.Development,
          flag: { applicationId: 'application-id', key: 'flag-key' },
          flagId: baseFlag.id,
          updatedAt: new Date('2024-01-01T00:00:00Z'),
        },
      ]);

      const filters = {
        applicationIds: [applicationId],
        createdAtStartDate: '2024-01-01',
        featureFlagTypes: [FeatureFlagType.Boolean],
        search: 'flag',
      };

      const result = await service.listFeatureFlags({ ...baseListParams, filters, with: { environments: true } });

      expect(mockRepositories.featureFlagsRepository.list).toHaveBeenCalledExactlyOnceWith({
        filters,
        pagination: { limit: 25, offset: 0 },
        sort: { direction: ColumnSortingDirection.ASC, field: 'key' },
      });
      expect(mockRepositories.featureFlagsRepository.count).toHaveBeenCalledExactlyOnceWith(filters);
      expect(result).toEqual({
        data: [
          {
            applicationId: 'app-1',
            applicationName: 'test-app',
            archived: false,
            createdAt: new Date('2024-01-01T00:00:00Z'),
            deletedAt: null,
            description: 'feature flag description',
            enabled: {
              development: true,
            },
            id: 'flag-1',
            key: 'flag-key',
            type: 'boolean',
            updatedAt: new Date('2024-01-01T00:00:00Z'),
          },
        ],
        metadata: { page: 1, rows: 25, records: 1, totalPages: 1, totalRecords: 1 },
      });
    });

    it('keeps incoming flagIds when filtering by enabled only', async () => {
      vi.mocked(mockRepositories.featureFlagsRepository.list).mockResolvedValue([baseFlag]);
      vi.mocked(mockRepositories.featureFlagsRepository.count).mockResolvedValue(1);
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([baseFlagEnvironment]);

      await service.listFeatureFlags({
        ...baseListParams,
        filters: { enabled: true, flagIds: [baseFlag.id] },
      });

      expect(mockRepositories.featureFlagsRepository.list).toHaveBeenCalledExactlyOnceWith({
        filters: { flagIds: [baseFlag.id] },
        pagination: { limit: 25, offset: 0 },
        sort: { direction: ColumnSortingDirection.ASC, field: 'key' },
      });
      expect(mockRepositories.featureFlagsRepository.count).toHaveBeenCalledExactlyOnceWith({
        flagIds: [baseFlag.id],
      });
    });

    it('returns empty results when environmentKeys have no matching flags', async () => {
      vi.mocked(mockRepositories.flagEnvironmentsRepository.list).mockResolvedValue([]);

      const result = await service.listFeatureFlags({
        ...baseListParams,
        filters: { environmentKeys: [EnvironmentKey.Development] },
      });

      expect(result).toEqual({
        data: [],
        metadata: {
          page: 1,
          records: 0,
          rows: 25,
          totalPages: 0,
          totalRecords: 0,
        },
      });
      expect(mockRepositories.featureFlagsRepository.list).not.toHaveBeenCalled();
      expect(mockRepositories.featureFlagsRepository.count).not.toHaveBeenCalled();
    });
  });

  describe('countFeatureFlags', () => {
    it('delegates to featureFlagsRepository.count with the provided filters', async () => {
      vi.mocked(mockRepositories.featureFlagsRepository.count).mockResolvedValue(7);

      const filters = { featureFlagTypes: [FeatureFlagType.Boolean] };
      const result = await service.countFeatureFlags(filters);

      expect(result).toBe(7);
      expect(mockRepositories.featureFlagsRepository.count).toHaveBeenCalledExactlyOnceWith(filters);
    });
  });

  describe('getFeatureFlagByApplicationNameAndKey', () => {
    it('delegates to featureFlagsRepository.getByApplicationNameAndKey', async () => {
      const joinedFlag = { ...baseFlag, applicationName: baseApplication.name };
      vi.mocked(mockRepositories.featureFlagsRepository.getByApplicationNameAndKey).mockResolvedValue(joinedFlag);

      const result = await service.getFeatureFlagByApplicationNameAndKey(baseApplication.name, baseFlag.key);

      expect(result).toEqual(joinedFlag);
      expect(mockRepositories.featureFlagsRepository.getByApplicationNameAndKey).toHaveBeenCalledExactlyOnceWith(
        baseApplication.name,
        baseFlag.key,
      );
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

    describe('createFeatureFlag', () => {
      it('authorizes on the target application before writing', async () => {
        await expect(
          service.createFeatureFlag({
            actor: { id: 'user-1' },
            applicationId: 'app-1',
          } as unknown as CreateFeatureFlagPayload),
        ).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'application', 'app-1');
        expect(mockRepositories.featureFlagsRepository.create).not.toHaveBeenCalled();
      });
    });

    describe('updateFeatureFlag', () => {
      it('authorizes on the feature flag before writing', async () => {
        await expect(service.updateFeatureFlag('flag-1', {}, 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'featureFlag', 'flag-1');
        expect(mockRepositories.featureFlagsRepository.updateById).not.toHaveBeenCalled();
      });

      it('disables enabled environments and writes a single archive log when archiving', async () => {
        const archivedFlag = { ...baseFlag, archived: true };
        mockAssertCanWrite.mockResolvedValue(undefined);
        mockRepositories.featureFlagsRepository.getById.mockResolvedValue(baseFlag);
        mockRepositories.featureFlagsRepository.updateById.mockResolvedValue(archivedFlag);
        mockRepositories.flagEnvironmentsRepository.list.mockResolvedValue([
          baseFlagEnvironment,
          { ...baseFlagEnvironment, environmentId: 'env-2' },
        ]);
        mockRepositories.flagEnvironmentsRepository.updateMany.mockResolvedValue([]);

        const result = await service.updateFeatureFlag(baseFlag.id, { archived: true }, 'user-1');

        expect(result).toEqual(archivedFlag);
        expect(mockRepositories.flagEnvironmentsRepository.list).toHaveBeenCalledExactlyOnceWith({
          filters: { enabled: true, flagIds: [baseFlag.id] },
          pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
        });
        expect(mockRepositories.flagEnvironmentsRepository.updateMany).toHaveBeenCalledExactlyOnceWith([
          { flagId: baseFlag.id, environmentId: baseEnvironment.id, enabled: false },
          { flagId: baseFlag.id, environmentId: 'env-2', enabled: false },
        ]);
        expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ action: ActionType.Archive, subjectType: SubjectType.FeatureFlag }),
        );
      });

      it('propagates errors from disabling environments and writes no log', async () => {
        mockAssertCanWrite.mockResolvedValue(undefined);
        mockRepositories.featureFlagsRepository.getById.mockResolvedValue(baseFlag);
        mockRepositories.featureFlagsRepository.updateById.mockResolvedValue({ ...baseFlag, archived: true });
        mockRepositories.flagEnvironmentsRepository.list.mockResolvedValue([baseFlagEnvironment]);
        mockRepositories.flagEnvironmentsRepository.updateMany.mockRejectedValue(new Error('db down'));

        await expect(service.updateFeatureFlag(baseFlag.id, { archived: true }, 'user-1')).rejects.toThrow('db down');
        expect(mockRepositories.logsRepository.create).not.toHaveBeenCalled();
      });

      it('still archives and logs when no environments are enabled', async () => {
        const archivedFlag = { ...baseFlag, archived: true };
        mockAssertCanWrite.mockResolvedValue(undefined);
        mockRepositories.featureFlagsRepository.getById.mockResolvedValue(baseFlag);
        mockRepositories.featureFlagsRepository.updateById.mockResolvedValue(archivedFlag);
        mockRepositories.flagEnvironmentsRepository.list.mockResolvedValue([]);
        mockRepositories.flagEnvironmentsRepository.updateMany.mockResolvedValue([]);

        const result = await service.updateFeatureFlag(baseFlag.id, { archived: true }, 'user-1');

        expect(result).toEqual(archivedFlag);
        expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ action: ActionType.Archive }),
        );
      });

      it('does not touch environments when restoring', async () => {
        const archivedFlag = { ...baseFlag, archived: true };
        mockAssertCanWrite.mockResolvedValue(undefined);
        mockRepositories.featureFlagsRepository.getById.mockResolvedValue(archivedFlag);
        mockRepositories.featureFlagsRepository.updateById.mockResolvedValue(baseFlag);

        await service.updateFeatureFlag(baseFlag.id, { archived: false }, 'user-1');

        expect(mockRepositories.flagEnvironmentsRepository.list).not.toHaveBeenCalled();
        expect(mockRepositories.flagEnvironmentsRepository.updateMany).not.toHaveBeenCalled();
        expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ action: ActionType.Restore }),
        );
      });
    });
  });
});
