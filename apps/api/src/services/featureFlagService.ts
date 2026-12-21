// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type {
  CreateFractional,
  CreateSegmentRulePayload,
  EnvironmentKey,
  FeatureFlagType,
  FeatureFlagVariation,
  FractionalValue,
} from 'shared-types';
import { ActionType, FieldErrorCode, RuleServeType, RulesServeAction, SubjectType } from 'shared-types';

import type {
  FeatureFlagsListFilters,
  FeatureFlagsJoined,
  FeatureFlagsUpdate,
} from 'repositories/featureFlagsRepository.js';
import type { RulesSelectJoined } from 'repositories/rulesRepository.js';
import buildListResult from 'utils/buildListResult.js';
import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import validateVariationValuesByFeatureFlagType from 'utils/validateVariationValuesByFeatureFlagType.js';
import { NotFoundError, ValidationError } from '../errors/AppError.js';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';
import { isSegmentRuleCondition } from 'shared-utils';
import type { SegmentsSelect } from 'repositories/segmentsRepository.js';
import type { EnvironmentSelect } from 'repositories/environmentsRepository.js';
import { ColumnSortingDirection } from '../types/common.js';
import type { Repositories } from 'utils/createRepositories.js';

export type FeatureFlagService = ReturnType<typeof createFeatureFlagService>;
type FeatureFlagWithEnvironments = FeatureFlagsJoined & {
  enabled: Record<string, boolean>;
};
interface ListFeatureFlagsFilters extends FeatureFlagsListFilters {
  enabled?: boolean;
  environmentKeys?: EnvironmentKey[];
}

export interface CreateFeatureFlagPayload {
  actorId: string;
  applicationId: string;
  defaultVariationKey: string;
  description: string;
  enabled: boolean;
  key: string;
  type: FeatureFlagType;
  variations: FeatureFlagVariation<FeatureFlagType>;
}

export interface DuplicateFeatureFlagPayload {
  targetApplicationId: string;
  key: string;
  description: string;
}

async function duplicateFeatureFlagSourceAndTarget(
  repos: Repositories,
  flagId: string,
  payload: DuplicateFeatureFlagPayload,
) {
  const sourceFlag = await repos.featureFlagsRepository.getById(flagId);
  const differentApplications = payload.targetApplicationId !== sourceFlag.applicationId;
  const [sourceFlagVariations, sourceFlagEnvironments, sourceFlagRules] = await Promise.all([
    repos.flagVariationsRepository.list({
      filters: { flagIds: [flagId] },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    }),
    repos.flagEnvironmentsRepository.list({
      filters: { flagIds: [flagId] },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    }),
    repos.rulesRepository.list({
      filters: { flagIds: [flagId] },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    }),
  ]);
  const applicationEnvironments = await repos.environmentsRepository.list({
    filters: { applicationIds: Array.from(new Set([payload.targetApplicationId, sourceFlag.applicationId])) },
    pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
  });
  const [sourceApplicationEnvironments, targetApplicationEnvironments, targetIdBySourceId] =
    applicationEnvironments.reduce<
      [Map<string, EnvironmentSelect>, Map<string, EnvironmentSelect>, Map<string, string>]
    >(
      (environments, environment) => {
        if (environment.applicationId === sourceFlag.applicationId) {
          const targetMatch = environments[1].get(environment.key);

          environments[0].set(environment.key, environment);

          if (targetMatch) {
            environments[2].set(environment.id, targetMatch.id);
          }
        }
        if (environment.applicationId === payload.targetApplicationId) {
          const sourceMatch = environments[0].get(environment.key);

          environments[1].set(environment.key, environment);

          if (sourceMatch) {
            environments[2].set(sourceMatch.id, environment.id);
          }
        }

        return environments;
      },
      [new Map(), new Map(), new Map()],
    );
  const variations = sourceFlagVariations.reduce<FeatureFlagVariation<FeatureFlagType>>((accumulator, variation) => {
    accumulator[variation.key] = variation.value;

    return accumulator;
  }, {});
  const initialDefaultVariationKey = sourceFlagEnvironments[0]?.defaultServeKey;

  if (!initialDefaultVariationKey) {
    throw new ValidationError({
      message: 'Source feature flag has no environment with a default variation',
    });
  }

  return {
    source: {
      flag: sourceFlag,
      variations: sourceFlagVariations,
      environments: sourceFlagEnvironments,
      rules: sourceFlagRules,
      applicationEnvironments: sourceApplicationEnvironments,
      variationValues: variations,
      initialDefaultVariationKey,
    },
    target: {
      applicationId: payload.targetApplicationId,
      applicationEnvironments: targetApplicationEnvironments,
      environmentIdBySourceId: targetIdBySourceId,
    },
    differentApplications,
  };
}

type DuplicateFeatureFlagData = Awaited<ReturnType<typeof duplicateFeatureFlagSourceAndTarget>>;

function createFeatureFlagService({
  repositories,
  withTransaction,
  services,
}: ServiceDependencies<'featureFlagService'>) {
  if (!withTransaction) {
    throw new Error('featureFlagService requires withTransaction');
  }

  type FeatureFlagListResult<T> = ReturnType<typeof buildListResult<T>>;

  function listFeatureFlags(
    params: ServiceListParams<FeatureFlagsJoined, ListFeatureFlagsFilters, { environments: true }>,
  ): Promise<FeatureFlagListResult<FeatureFlagWithEnvironments>>;
  function listFeatureFlags(
    params: ServiceListParams<FeatureFlagsJoined, ListFeatureFlagsFilters, { environments?: false }>,
  ): Promise<FeatureFlagListResult<FeatureFlagsJoined>>;
  async function listFeatureFlags(
    params: ServiceListParams<FeatureFlagsJoined, ListFeatureFlagsFilters, { environments?: boolean }>,
  ) {
    const { filters: paramsFilters = {}, pagination, sort } = params;
    const { enabled, environmentKeys, ...filters } = paramsFilters;
    const offset = (pagination.page - 1) * pagination.rows;
    const featureFlagEnvironmentsByFlagId = new Map<string, Record<string, boolean>>();
    let listFilters: FeatureFlagsListFilters = filters;

    if (params.with?.environments || enabled !== undefined || environmentKeys?.length) {
      const featureFlagEnvironments = await repositories.flagEnvironmentsRepository.list({
        filters: {
          flagIds: paramsFilters?.flagIds,
          enabled,
          environmentKeys,
        },
        pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
      });

      for (const environment of featureFlagEnvironments) {
        featureFlagEnvironmentsByFlagId.set(environment.flagId, {
          ...(featureFlagEnvironmentsByFlagId.get(environment.flagId) ?? {}),
          [environment.environmentKey]: environment.enabled,
        });
      }

      if (environmentKeys?.length) {
        const filteredFlagIds = Array.from(featureFlagEnvironmentsByFlagId.keys());

        if (filteredFlagIds.length === 0) {
          return buildListResult([], 0, pagination);
        }

        listFilters = {
          ...filters,
          flagIds: filteredFlagIds,
        };
      }
    }

    const [data, totalRecords] = await Promise.all([
      repositories.featureFlagsRepository.list({
        filters: listFilters,
        pagination: { limit: pagination.rows, offset },
        sort,
      }),
      repositories.featureFlagsRepository.count(listFilters),
    ]);

    if (params.with?.environments) {
      const featureFlagsWithEnvironments: FeatureFlagWithEnvironments[] = data.map((flag) => ({
        ...flag,
        enabled: featureFlagEnvironmentsByFlagId.get(flag.id) ?? {},
      }));

      return buildListResult(featureFlagsWithEnvironments, totalRecords, pagination);
    }

    return buildListResult(data, totalRecords, pagination);
  }

  function getEnvironmentIdMatch(environmentMap: Map<string, string>, environmentId: string) {
    const environmentIdMatch = environmentMap.get(environmentId);

    if (!environmentIdMatch) {
      throw new ValidationError({
        message: `Environment with id of ${environmentId} has no matching entry.`,
      });
    }

    return environmentIdMatch;
  }

  function getVariationIdMatch(variationMap: Map<string, string>, variationId: string) {
    const variationIdMatch = variationMap.get(variationId);

    if (!variationIdMatch) {
      throw new ValidationError({
        message: `Source variation with id of ${variationId} has no matching target variation.`,
      });
    }

    return variationIdMatch;
  }

  function getSegmentIdMatch(segmentMap: Map<string, string>, segmentId: string) {
    const segmentIdMatch = segmentMap.get(segmentId);

    if (!segmentIdMatch) {
      throw new ValidationError({
        message: `Source segment with id of ${segmentId} has no matching target segment.`,
      });
    }

    return segmentIdMatch;
  }

  function getSourceFractionalsById(sourceFlagRules: DuplicateFeatureFlagData['source']['rules']) {
    const sourceFractionalsById = new Map<string, FractionalValue>();

    for (const rule of sourceFlagRules) {
      if (rule.serveFractionalId) {
        if (!rule.serveFractional) {
          throw new ValidationError({
            message: `Source fractional with id of ${rule.serveFractionalId} was not found.`,
          });
        }

        const { id, ...fractional } = rule.serveFractional;

        sourceFractionalsById.set(rule.serveFractionalId, fractional);
      }
    }

    return sourceFractionalsById;
  }

  function getTargetVariationIdBySourceId(
    sourceFlagVariations: DuplicateFeatureFlagData['source']['variations'],
    targetVariationsByKey: Map<string, string>,
  ) {
    const targetVariationIdBySourceId = new Map<string, string>();

    for (const variation of sourceFlagVariations) {
      const targetVariationId = targetVariationsByKey.get(variation.key);

      if (!targetVariationId) {
        throw new ValidationError({
          message: `Source variation with key of ${variation.key} has no matching target variation.`,
        });
      }

      targetVariationIdBySourceId.set(variation.id, targetVariationId);
    }

    return targetVariationIdBySourceId;
  }

  // TODO: DONT PASS IN THE WHOLE THING
  function validateDuplicateEnvironmentKeys(
    sourceEnvironments: Map<string, EnvironmentSelect>,
    targetEnvironments: Map<string, EnvironmentSelect>,
  ) {
    if (
      sourceEnvironments.size !== targetEnvironments.size ||
      ![...sourceEnvironments.keys()].every((key) => targetEnvironments.has(key))
    ) {
      throw new ValidationError({
        message: 'Target application has inconsistent environment keys',
        detail: 'The target application must have the same unique environment keys as the source application.',
      });
    }
  }

  async function getSourceSegments(repos: Repositories, sourceFlagRules: DuplicateFeatureFlagData['source']['rules']) {
    const ruleSegmentIds = new Set<string>();

    for (const rule of sourceFlagRules) {
      for (const condition of rule.conditions) {
        if (isSegmentRuleCondition(condition) && condition.segmentId) {
          ruleSegmentIds.add(condition.segmentId);
        }
      }
    }

    if (!ruleSegmentIds.size) {
      return { sourceSegments: [] as SegmentsSelect[], sourceSegmentsRules: [] as RulesSelectJoined[] };
    }

    const sourceSegments = await repos.segmentsRepository.list({
      filters: { segmentIds: Array.from(ruleSegmentIds) },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    });
    const sourceSegmentsRules = await repos.rulesRepository.list({
      filters: { segmentIds: Array.from(ruleSegmentIds) },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    });

    return { sourceSegments, sourceSegmentsRules };
  }

  // TODO: DONT PASS IN PLAN
  async function updateDuplicateFlagEnvironments(
    services: ServiceDependencies<'featureFlagService'>['services'],
    plan: DuplicateFeatureFlagData,
    targetFlagId: string,
    targetVariationIdBySourceId: Map<string, string>,
    actorId: string,
  ) {
    for (const sourceEnvironment of plan.source.environments) {
      const environmentId = plan.differentApplications
        ? getEnvironmentIdMatch(plan.target.environmentIdBySourceId, sourceEnvironment.environmentId)
        : sourceEnvironment.environmentId;
      const defaultServeId = getVariationIdMatch(targetVariationIdBySourceId, sourceEnvironment.defaultServeId);

      await services.flagEnvironmentsService.updateFlagEnvironment(
        targetFlagId,
        environmentId,
        { defaultServeId },
        actorId,
      );
    }
  }

  async function createDuplicateSegments(
    services: ServiceDependencies<'featureFlagService'>['services'],
    sourceSegments: SegmentsSelect[],
    sourceSegmentsRules: RulesSelectJoined[],
    targetApplicationId: string,
    targetIdBySourceId: Map<string, string>,
    actorId: string,
  ) {
    const targetSegmentIdBySourceId = new Map<string, string>();

    if (!sourceSegments.length) {
      return { targetSegmentIdBySourceId, targetSegmentsRules: [] as CreateSegmentRulePayload[] };
    }

    const segmentsPayload = sourceSegments.map((segment) => ({
      applicationId: targetApplicationId,
      key: segment.key,
      description: segment.description,
    }));
    const createdTargetSegments = await services.segmentsService.createManySegments(segmentsPayload, actorId);
    const createdSegmentKeyToId = new Map(createdTargetSegments.map((segment) => [segment.key, segment.id]));

    for (const segment of sourceSegments) {
      const targetSegmentId = createdSegmentKeyToId.get(segment.key);

      if (!targetSegmentId) {
        throw new ValidationError({
          message: `Source segment with key of ${segment.key} has no matching target segment.`,
        });
      }
      targetSegmentIdBySourceId.set(segment.id, targetSegmentId);
    }

    const targetSegmentsRules = sourceSegmentsRules.map((rule) => {
      if (!rule.segmentKey) {
        throw new ValidationError({
          message: `A source segment rule with key of ${rule.key} is missing its segment key`,
        });
      }

      const segmentId = createdSegmentKeyToId.get(rule.segmentKey);

      if (!segmentId) {
        throw new ValidationError({
          message: `A source segment rule with key of ${rule.key} has an invalid segment key of ${rule.segmentKey}`,
        });
      }

      const environmentId = getEnvironmentIdMatch(targetIdBySourceId, rule.environmentId);

      return {
        conditions: rule.conditions,
        environmentId,
        key: rule.key,
        orderPosition: rule.orderPosition,
        segmentId,
      };
    });

    return { targetSegmentIdBySourceId, targetSegmentsRules };
  }

  // TODO: DONT PASS IN PLAN ONLY WHAT IS NEEDED FOR DUPLICATION
  function buildDuplicateFlagRules(
    plan: DuplicateFeatureFlagData,
    sourceFractionalsById: Map<string, FractionalValue>,
    targetVariationIdBySourceId: Map<string, string>,
    targetSegmentIdBySourceId: Map<string, string>,
    targetFlagId: string,
    targetApplicationId: string,
  ) {
    return plan.source.rules.map((rule) => {
      let serve: CreateFractional | undefined;
      const serveVariationId = rule.serveVariationId
        ? getVariationIdMatch(targetVariationIdBySourceId, rule.serveVariationId)
        : null;
      const conditions = rule.conditions.map((condition) => {
        if (plan.differentApplications && isSegmentRuleCondition(condition)) {
          return { ...condition, segmentId: getSegmentIdMatch(targetSegmentIdBySourceId, condition.segmentId) };
        }

        return condition;
      });

      if (rule.serveFractionalId) {
        const fractional = sourceFractionalsById.get(rule.serveFractionalId);

        if (!fractional) {
          throw new ValidationError({
            message: `Source fractional with id of ${rule.serveFractionalId} was not found.`,
          });
        }

        serve = {
          type: RuleServeType.Fractional,
          action: RulesServeAction.Create,
          value: fractional,
        };
      }

      return {
        conditions,
        flagId: targetFlagId,
        applicationId: targetApplicationId,
        key: rule.key,
        environmentId: plan.differentApplications
          ? getEnvironmentIdMatch(plan.target.environmentIdBySourceId, rule.environmentId)
          : rule.environmentId,
        orderPosition: rule.orderPosition,
        serveFractionalId: null,
        serveVariationId,
        serve,
      };
    });
  }

  const service = {
    createFeatureFlag: async (payload: CreateFeatureFlagPayload) => {
      await services.authorizationService.assertCanWrite(payload.actorId, 'application', payload.applicationId);

      if (Object.keys(payload.variations).length === 0) {
        throw new ValidationError({
          message: 'variations must be an object with at least one key',
          detail: 'At least one variation is required.',
          errors: [{ field: 'variations', code: FieldErrorCode.TooShort }],
        });
      }

      validateVariationValuesByFeatureFlagType(payload.type, payload.variations);

      if (!(payload.defaultVariationKey in payload.variations)) {
        throw new ValidationError({
          message: 'defaultVariationKey must exist in variations',
          detail: 'The default variation must be one of the provided variations.',
          errors: [{ field: 'defaultVariationKey', code: FieldErrorCode.Invalid }],
        });
      }

      const application = await repositories.applicationsRepository.findById(payload.applicationId);

      if (!application) {
        throw new NotFoundError({
          message: 'Application not found',
          detail: 'Application not found.',
          context: { applicationId: payload.applicationId },
        });
      }

      return withTransaction(async (repos) => {
        const flag = await repos.featureFlagsRepository.create({
          applicationId: payload.applicationId,
          description: payload.description,
          key: payload.key,
          type: payload.type,
        });

        const variations = await Promise.all(
          Object.entries(payload.variations).map(([key, value]) =>
            repos.flagVariationsRepository.create({ flagId: flag.id, key, value }),
          ),
        );

        const defaultServeId = variations.find((variation) => variation.key === payload.defaultVariationKey)?.id;

        if (!defaultServeId) {
          throw new ValidationError({
            message: 'defaultVariationKey did not resolve to a variation',
            detail: 'The default variation must be one of the provided variations.',
            errors: [{ field: 'defaultVariationKey', code: FieldErrorCode.Invalid }],
          });
        }

        const flagEnvironments = await services.flagEnvironmentsService.provisionForFlag(
          { applicationId: payload.applicationId, flagId: flag.id, defaultServeId, enabled: payload.enabled },
          repos,
        );

        const baseLogEntry = {
          action: ActionType.Create,
          actorId: payload.actorId,
          applicationId: flag.applicationId,
          oldData: null,
        };
        const variationLogEntries = variations.map((variation) => ({
          ...baseLogEntry,
          subjectId: variation.id,
          subjectKey: variation.key,
          subjectType: SubjectType.Variation,
          newData: variation,
        }));
        const flagLogEntry = {
          ...baseLogEntry,
          subjectId: flag.id,
          subjectKey: flag.key,
          subjectType: SubjectType.FeatureFlag,
          newData: flag,
        };
        const flagEnvironmentsLogEntries = flagEnvironments.map((flagEnvironment) => ({
          ...baseLogEntry,
          environmentId: flagEnvironment.environmentId,
          subjectId: flag.id,
          subjectKey: flag.key,
          subjectType: SubjectType.FeatureFlagEnvironment,
          newData: flagEnvironment,
        }));

        await Promise.all(
          [...variationLogEntries, flagLogEntry, ...flagEnvironmentsLogEntries].map((logEntry) =>
            repos.logsRepository.create(logEntry),
          ),
        );

        return flag;
      });
    },

    duplicateFeatureFlag: async (flagId: string, payload: DuplicateFeatureFlagPayload, actorId: string) => {
      return withTransaction(async (repos, services) => {
        const duplicatefeatureFlagData = await duplicateFeatureFlagSourceAndTarget(repos, flagId, payload);
        const createdTargetFeatureFlag = await services.featureFlagService.createFeatureFlag({
          actorId,
          applicationId: duplicatefeatureFlagData.target.applicationId,
          defaultVariationKey: duplicatefeatureFlagData.source.initialDefaultVariationKey,
          description: payload.description,
          enabled: false,
          key: payload.key,
          type: duplicatefeatureFlagData.source.flag.type,
          variations: duplicatefeatureFlagData.source.variationValues,
        });
        const targetVariations = await services.variationsService.listVariations({
          filters: { flagIds: [createdTargetFeatureFlag.id] },
          pagination: { rows: PAGINATION_NO_LIMIT, page: 1 },
          sort: {
            field: 'key',
            direction: ColumnSortingDirection.ASC,
          },
        });
        const targetVariationsByKey = new Map(targetVariations.data.map((variation) => [variation.key, variation.id]));
        const sourceFractionalsById = getSourceFractionalsById(duplicatefeatureFlagData.source.rules);
        const targetVariationIdBySourceId = getTargetVariationIdBySourceId(
          duplicatefeatureFlagData.source.variations,
          targetVariationsByKey,
        );
        let sourceSegments: SegmentsSelect[] = [];
        let sourceSegmentsRules: RulesSelectJoined[] = [];

        if (duplicatefeatureFlagData.differentApplications) {
          validateDuplicateEnvironmentKeys(
            duplicatefeatureFlagData.source.applicationEnvironments,
            duplicatefeatureFlagData.target.applicationEnvironments,
          );
          ({ sourceSegments, sourceSegmentsRules } = await getSourceSegments(
            repos,
            duplicatefeatureFlagData.source.rules,
          ));
        }

        await updateDuplicateFlagEnvironments(
          services,
          duplicatefeatureFlagData,
          createdTargetFeatureFlag.id,
          targetVariationIdBySourceId,
          actorId,
        );
        const { targetSegmentIdBySourceId, targetSegmentsRules } = await createDuplicateSegments(
          services,
          sourceSegments,
          sourceSegmentsRules,
          duplicatefeatureFlagData.target.applicationId,
          duplicatefeatureFlagData.target.environmentIdBySourceId,
          actorId,
        );
        const targetFlagRules = buildDuplicateFlagRules(
          duplicatefeatureFlagData,
          sourceFractionalsById,
          targetVariationIdBySourceId,
          targetSegmentIdBySourceId,
          createdTargetFeatureFlag.id,
          duplicatefeatureFlagData.target.applicationId,
        );

        await services.rulesService.createMany([...targetSegmentsRules, ...targetFlagRules], actorId);

        return createdTargetFeatureFlag;
      });
    },

    listFeatureFlags,

    countFeatureFlags: async (filters?: FeatureFlagsListFilters) => {
      return repositories.featureFlagsRepository.count(filters);
    },

    getFeatureFlagById: async (featureFlagId: string) => {
      const flag = await repositories.featureFlagsRepository.getById(featureFlagId);

      return flag;
    },

    getFeatureFlagByApplicationNameAndKey: async (applicationName: string, featureFlagKey: string) => {
      const featureFlag = await repositories.featureFlagsRepository.getByApplicationNameAndKey(
        applicationName,
        featureFlagKey,
      );

      return featureFlag;
    },

    updateFeatureFlag: async (flagId: string, payload: FeatureFlagsUpdate, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'featureFlag', flagId);

      const featureFlag = await repositories.featureFlagsRepository.getById(flagId);

      return withTransaction(async (repos) => {
        const updatedFlag = await repos.featureFlagsRepository.updateById(flagId, payload);
        let action = ActionType.Edit;

        if (featureFlag.archived && !updatedFlag.archived) {
          action = ActionType.Restore;
        } else if (!featureFlag.archived && updatedFlag.archived) {
          action = ActionType.Archive;
          const enabledFlagEnvironments = await repos.flagEnvironmentsRepository.list({
            filters: { enabled: true, flagIds: [flagId] },
            pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
          });
          await repos.flagEnvironmentsRepository.updateMany(
            enabledFlagEnvironments.map(({ environmentId }) => ({ flagId, environmentId, enabled: false })),
          );
        }

        const featureFlagLogEntry = {
          action,
          actorId,
          applicationId: updatedFlag.applicationId,
          oldData: featureFlag,
          subjectId: updatedFlag.id,
          subjectKey: updatedFlag.key,
          subjectType: SubjectType.FeatureFlag,
          newData: updatedFlag,
        };

        await repos.logsRepository.create(featureFlagLogEntry);

        return updatedFlag;
      });
    },
  };

  return service;
}

export default createFeatureFlagService;
