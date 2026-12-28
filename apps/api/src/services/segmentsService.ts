// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { segments } from 'db/schema/segments.js';
import type {
  SegmentsCreate,
  SegmentsFilters,
  SegmentsListWith,
  SegmentsUpdate,
} from 'repositories/segmentsRepository.js';
import listParamsSortToString from 'utils/listParamsSortToString.js';
import buildListResult from 'utils/buildListResult.js';

import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { ActionType, FieldErrorCode, SubjectType } from 'shared-types';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';

export type SegmentsService = ReturnType<typeof createSegmentsService>;

export interface DuplicateManySegmentsPayload {
  sourceSegmentIds: string[];
  targetApplicationId: string;
}

function createSegmentsService({ repositories, withTransaction, services }: ServiceDependencies<'segmentsService'>) {
  async function listSegments(
    params: ServiceListParams<typeof segments.$inferSelect, SegmentsFilters, SegmentsListWith>,
  ) {
    const sort = listParamsSortToString(params.sort.field, params.sort.direction);
    const [segmentsResult, countResult] = await Promise.all([
      repositories.segmentsRepository.list({
        filters: params.filters,
        pagination: {
          limit: params.pagination.rows,
          offset: (params.pagination.page - 1) * params.pagination.rows,
        },
        sort: params.sort,
        with: params.with,
      }),
      repositories.segmentsRepository.count({
        filters: params.filters,
      }),
    ]);

    return buildListResult(segmentsResult, countResult, params.pagination, {
      search: params.filters?.search,
      sort,
    });
  }

  return {
    createSegment: async (payload: SegmentsCreate, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'application', payload.applicationId);

      const existing = await repositories.segmentsRepository.findByKey(payload.applicationId, payload.key);

      if (existing) {
        throw new ConflictError({
          message: 'Segment with this key already exists',
          detail: 'A segment with this key already exists for this application.',
          errors: [{ field: 'key', code: FieldErrorCode.Duplicate }],
          context: { applicationId: payload.applicationId, key: payload.key },
        });
      }

      return withTransaction(async (repos) => {
        const segment = await repos.segmentsRepository.create(payload);
        await repos.logsRepository.create({
          action: ActionType.Create,
          actorId,
          applicationId: segment.applicationId,
          subjectId: segment.id,
          subjectKey: segment.key,
          subjectType: SubjectType.Segment,
          newData: segment,
          oldData: null,
        });

        return segment;
      });
    },
    createManySegments: async (payload: SegmentsCreate[], actorId: string) => {
      await services.authorizationService.assertCanWrite(
        actorId,
        'application',
        payload.map((segment) => segment.applicationId),
      );

      const existingSegments = await Promise.all(
        payload.map((segment) => repositories.segmentsRepository.findByKey(segment.applicationId, segment.key)),
      );

      const existingSegmentKeys = existingSegments.reduce<string[]>((existingKeys, segment) => {
        if (segment) {
          existingKeys.push(segment.key);
        }

        return existingKeys;
      }, []);

      if (existingSegmentKeys.length) {
        throw new ConflictError({
          message: 'Creating segments failed due to existing keys',
          detail: `Segments with these keys already exist: ${existingSegmentKeys.join(', ')}.`,
          errors: existingSegmentKeys.map(() => ({ field: 'key', code: FieldErrorCode.Duplicate })),
          context: { keys: existingSegmentKeys },
        });
      }

      return withTransaction(async (repos) => {
        const segments = await repos.segmentsRepository.createMany(payload);
        const baseLogEntry = {
          action: ActionType.Create,
          actorId,
          oldData: null,
        };

        const logEntries = segments.map((segment) => ({
          ...baseLogEntry,
          applicationId: segment.applicationId,
          subjectId: segment.id,
          subjectKey: segment.key,
          subjectType: SubjectType.Segment,
          newData: segment,
        }));

        await Promise.all(logEntries.map((logEntry) => repos.logsRepository.create(logEntry)));

        return segments;
      });
    },
    duplicateManySegments: async (payload: DuplicateManySegmentsPayload, actorId: string) => {
      const sourceIds = Array.from(new Set(payload.sourceSegmentIds));

      if (!sourceIds.length) {
        return [];
      }

      return withTransaction(async (repos, services) => {
        const [sourceSegments, sourceSegmentsRules] = await Promise.all([
          repos.segmentsRepository.list({
            filters: { segmentIds: sourceIds },
            pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
          }),
          repos.rulesRepository.list({
            filters: { segmentIds: sourceIds },
            pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
          }),
        ]);
        const sourceSegmentIds = new Set(sourceSegments.map((segment) => segment.id));

        for (const id of sourceIds) {
          if (!sourceSegmentIds.has(id)) {
            throw new ValidationError({
              message: `Source segment with id of ${id} has no matching target segment.`,
            });
          }
        }

        const segmentsPayload = sourceSegments.map((segment) => ({
          applicationId: payload.targetApplicationId,
          key: segment.key,
          description: segment.description,
        }));
        const createdTargetSegments = await services.segmentsService.createManySegments(segmentsPayload, actorId);
        const createdSegmentKeyToId = new Map(createdTargetSegments.map((segment) => [segment.key, segment.id]));
        const targetSegmentIdBySourceId = new Map<string, string>();

        for (const segment of sourceSegments) {
          const targetSegmentId = createdSegmentKeyToId.get(segment.key);

          if (!targetSegmentId) {
            throw new ValidationError({
              message: 'Copying segments failed due to missing target segment.',
              detail: `Source segment with key of ${segment.key} has no matching target segment.`,
            });
          }

          targetSegmentIdBySourceId.set(segment.id, targetSegmentId);
        }

        for (const segment of sourceSegments) {
          const sourceRulesIds = sourceSegmentsRules
            .filter((rule) => rule.segmentId === segment.id)
            .map((rule) => rule.id);

          if (sourceRulesIds.length) {
            const targetSegmentId = targetSegmentIdBySourceId.get(segment.id);
            if (!targetSegmentId) {
              throw new ValidationError({
                message: 'Copying segments failed due to missing target segment.',
                detail: `Source segment with key of ${segment.key} has no matching target segment.`,
              });
            }

            await services.rulesService.duplicateManyRules(
              {
                sourceRulesIds,
                targetRulesParentId: targetSegmentId,
              },
              actorId,
            );
          }
        }

        return createdTargetSegments;
      });
    },
    listSegments,
    findSegmentById: async (id: string) => {
      const segment = await repositories.segmentsRepository.findById(id);

      return segment;
    },
    getSegmentById: async (id: string) => {
      const segment = await repositories.segmentsRepository.getById(id);

      return segment;
    },
    getSegmentByApplicationNameAndKey: async (applicationName: string, segmentKey: string) => {
      const segment = await repositories.segmentsRepository.getByApplicationNameAndKey(applicationName, segmentKey);
      const counts = await repositories.segmentsRepository.countFlagTargetsPerEnvironment(segment.id);
      const flagTargetCounts = Object.fromEntries(counts.map(({ environmentKey, count }) => [environmentKey, count]));

      return { ...segment, flagTargetCounts };
    },
    findSegmentByKey: async (applicationId: string, segmentKey: string) => {
      const segment = await repositories.segmentsRepository.findByKey(applicationId, segmentKey);

      return segment;
    },
    updateSegment: async (id: string, payload: SegmentsUpdate, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'segment', id);

      const existingSegment = await repositories.segmentsRepository.findById(id);

      return withTransaction(async (repos) => {
        const segment = await repos.segmentsRepository.updateById(id, payload);

        if (!segment) {
          throw new NotFoundError({ message: 'Segment not found', detail: 'Segment not found.', context: { id } });
        }

        await repos.logsRepository.create({
          action: ActionType.Edit,
          actorId,
          applicationId: segment.applicationId,
          subjectId: segment.id,
          subjectKey: segment.key,
          subjectType: SubjectType.Segment,
          newData: segment,
          oldData: existingSegment,
        });

        return segment;
      });
    },
  };
}

export default createSegmentsService;
