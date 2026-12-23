// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import {
  type CreateFractional,
  type UpdateFractional,
  RuleServeType,
  type UpdateFeatureFlagRulePayload,
  type UpdateSegmentRulePayload,
  type CreateSegmentRulePayload,
  type CreateFeatureFlagRulePayload,
  type FractionalValue,
  ActionType,
  FieldErrorCode,
  SubjectType,
  RuleConditionType,
} from 'shared-types';
import { isFeatureFlagRule, isSegmentRule, isSegmentRuleCondition } from 'shared-utils';

import type {
  RulesCreate,
  RulesFilters,
  RulesSelect,
  RulesSelectJoined,
  RulesUpdate,
} from 'repositories/rulesRepository.js';
import type { AssertCanWrite } from 'services/authorizationService.js';
import type { Repositories } from 'utils/createRepositories.js';
import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import validateRuleConditions from 'utils/validateRuleConditions.js';
import { ConflictError, UnprocessableError, ValidationError } from '../errors/AppError.js';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';
import { ColumnSortingDirection, RuleType } from '../types/common.js';

export enum RulesServeAction {
  Create = 'create',
  Update = 'update',
}

interface DuplicateRulePayload {
  existingRuleId: string;
  newRuleKey: string;
  toEnvironmentId: string;
}

export interface DuplicateManyRulesPayload {
  sourceRulesIds: string[];
  targetRulesParentId: string;
}

interface DuplicateFeatureFlagRulesData {
  kind: RuleType.FeatureFlag;
  sourceRules: RulesSelectJoined[];
  differentApplications: boolean;
  target: {
    applicationId: string;
    flagId: string;
    environmentIdBySourceId: Map<string, string>;
    variationIdBySourceId: Map<string, string>;
    segmentIdBySourceId: Map<string, string>;
  };
}

interface DuplicateSegmentRulesData {
  kind: RuleType.Segment;
  sourceRules: RulesSelectJoined[];
  target: {
    environmentIdBySourceId: Map<string, string>;
    segmentIdByKey: Map<string, string>;
  };
}

type DuplicateRulesData = DuplicateFeatureFlagRulesData | DuplicateSegmentRulesData;

export type RulesService = ReturnType<typeof createRulesService>;

type CreateRulePayload = RulesCreate & {
  serve?: CreateFractional;
};
type UpdateFeatureFlagRuleInput = Omit<UpdateFeatureFlagRulePayload, 'id'> & {
  serve?: UpdateFractional | CreateFractional;
};
type UpdateSegmentRuleInput = Omit<UpdateSegmentRulePayload, 'id'> & {
  serve?: never;
};
type UpdateRulePayload = UpdateFeatureFlagRuleInput | UpdateSegmentRuleInput;
type UpdateRuleData = Omit<UpdateRulePayload, 'serve'>;
type UpdateFeatureFlagRuleData = Omit<UpdateFeatureFlagRuleInput, 'serve'>;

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

function buildDuplicateRules(payload: DuplicateRulesData): CreateRulePayload[] {
  if (payload.kind === RuleType.Segment) {
    return payload.sourceRules.map((rule) => {
      if (!rule.segmentKey) {
        throw new ValidationError({
          message: `A source segment rule with key of ${rule.key} is missing its segment key`,
        });
      }

      const segmentId = payload.target.segmentIdByKey.get(rule.segmentKey);

      if (!segmentId) {
        throw new ValidationError({
          message: `A source segment rule with key of ${rule.key} has an invalid segment key of ${rule.segmentKey}`,
        });
      }

      return {
        conditions: rule.conditions,
        environmentId: getEnvironmentIdMatch(payload.target.environmentIdBySourceId, rule.environmentId),
        key: rule.key,
        orderPosition: rule.orderPosition,
        segmentId,
      };
    });
  }

  const sourceFractionalsById = new Map<string, FractionalValue>();

  for (const rule of payload.sourceRules) {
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

  return payload.sourceRules.map((rule) => {
    let serve: CreateFractional | undefined;
    const serveVariationId = rule.serveVariationId
      ? getVariationIdMatch(payload.target.variationIdBySourceId, rule.serveVariationId)
      : null;
    const conditions = rule.conditions.map((condition) => {
      if (payload.differentApplications && isSegmentRuleCondition(condition)) {
        return {
          ...condition,
          segmentId: getSegmentIdMatch(payload.target.segmentIdBySourceId, condition.segmentId),
        };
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
        value: {
          ...fractional,
          weights: fractional.weights.map(([variationId, weight]) => [
            getVariationIdMatch(payload.target.variationIdBySourceId, variationId),
            weight,
          ]),
        },
      };
    }

    return {
      conditions,
      flagId: payload.target.flagId,
      applicationId: payload.target.applicationId,
      key: rule.key,
      environmentId: payload.differentApplications
        ? getEnvironmentIdMatch(payload.target.environmentIdBySourceId, rule.environmentId)
        : rule.environmentId,
      orderPosition: rule.orderPosition,
      serveFractionalId: null,
      serveVariationId,
      serve,
    };
  });
}

async function getDuplicateRulesData(
  repositories: Repositories,
  sourceRulesIds: string[],
  targetRulesParentId: string,
): Promise<DuplicateRulesData> {
  const sourceRules = await Promise.all(sourceRulesIds.map((id) => repositories.rulesRepository.getById(id)));

  for (const rule of sourceRules) {
    if (rule.deletedAt) {
      throw new ValidationError({ message: `Source rule with id of ${rule.id} is deleted.` });
    }
  }

  // All source rules must be the same type and belong to one parent
  let sourceParentIds: Set<string>;
  let sourceKind: RuleType;
  const featureFlagRules = sourceRules.filter(isFeatureFlagRule);

  if (featureFlagRules.length === sourceRules.length) {
    sourceKind = RuleType.FeatureFlag;
    sourceParentIds = new Set(featureFlagRules.map((rule) => rule.flagId));
  } else {
    const segmentRules = sourceRules.filter(isSegmentRule);

    if (segmentRules.length === sourceRules.length) {
      sourceKind = RuleType.Segment;
      sourceParentIds = new Set(segmentRules.map((rule) => rule.segmentId));
    } else {
      throw new ValidationError({ message: 'Source rules must belong to the same parent of the target type.' });
    }
  }

  const sourceParentId = sourceParentIds.values().next().value;

  if (!sourceParentId || sourceParentIds.size !== 1) {
    throw new ValidationError({ message: 'Source rules must belong to the same parent of the target type.' });
  }

  const [sourceParent, targetParent] =
    sourceKind === RuleType.FeatureFlag
      ? await Promise.all([
          repositories.featureFlagsRepository.getById(sourceParentId),
          repositories.featureFlagsRepository.getById(targetRulesParentId),
        ])
      : await Promise.all([
          repositories.segmentsRepository.getById(sourceParentId),
          repositories.segmentsRepository.getById(targetRulesParentId),
        ]);
  const sourceEnvironmentIds = Array.from(new Set(sourceRules.map((rule) => rule.environmentId)));
  const [sourceEnvironments, targetEnvironments] = await Promise.all([
    repositories.environmentsRepository.list({
      filters: { environmentIds: sourceEnvironmentIds },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    }),
    repositories.environmentsRepository.list({
      filters: { applicationIds: [targetParent.applicationId] },
      pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
    }),
  ]);
  const targetEnvironmentIdsByKey = new Map(targetEnvironments.map((environment) => [environment.key, environment.id]));
  const environmentIdBySourceId = new Map<string, string>();

  // Environment IDs differ between applications, so match environments by key.
  for (const environment of sourceEnvironments) {
    const targetId = targetEnvironmentIdsByKey.get(environment.key);
    if (environment.applicationId === sourceParent.applicationId && targetId) {
      environmentIdBySourceId.set(environment.id, targetId);
    }
  }

  for (const id of sourceEnvironmentIds) {
    getEnvironmentIdMatch(environmentIdBySourceId, id);
  }

  if (sourceKind === RuleType.Segment) {
    return {
      kind: RuleType.Segment,
      sourceRules,
      target: {
        environmentIdBySourceId,
        // Segment rules target the corresponding segment by its key
        segmentIdByKey: new Map([[sourceParent.key, targetParent.id]]),
      },
    };
  }

  const variations = await repositories.flagVariationsRepository.list({
    filters: { flagIds: Array.from(new Set([sourceParentId, targetParent.id])) },
    pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
  });
  const targetVariationIdsByKey = new Map(
    variations
      .filter((variation) => variation.flagId === targetParent.id)
      .map((variation) => [variation.key, variation.id]),
  );
  const variationIdBySourceId = new Map<string, string>();

  // Remap variation references by key because source and target IDs are different
  for (const variation of variations) {
    if (variation.flagId === sourceParentId) {
      const targetId = targetVariationIdsByKey.get(variation.key);
      if (targetId) variationIdBySourceId.set(variation.id, targetId);
    }
  }

  const sourceSegmentIds = Array.from(
    new Set(
      sourceRules.flatMap((rule) =>
        rule.conditions.filter(isSegmentRuleCondition).map((condition) => condition.segmentId),
      ),
    ),
  );
  const segmentIdBySourceId = new Map<string, string>();

  // Match the rules' segment references to the corresponding segments in the target application
  if (sourceSegmentIds.length) {
    const [sourceSegments, targetSegments] = await Promise.all([
      repositories.segmentsRepository.list({
        filters: { segmentIds: sourceSegmentIds },
        pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
      }),
      repositories.segmentsRepository.list({
        filters: { applicationIds: [targetParent.applicationId] },
        pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
      }),
    ]);
    const targetSegmentIdsByKey = new Map(targetSegments.map((segment) => [segment.key, segment.id]));

    for (const segment of sourceSegments) {
      const targetId = targetSegmentIdsByKey.get(segment.key);
      if (segment.applicationId === sourceParent.applicationId && targetId) {
        segmentIdBySourceId.set(segment.id, targetId);
      }
    }

    for (const id of sourceSegmentIds) {
      getSegmentIdMatch(segmentIdBySourceId, id);
    }
  }

  return {
    kind: RuleType.FeatureFlag,
    sourceRules,
    differentApplications: sourceParent.applicationId !== targetParent.applicationId,
    target: {
      applicationId: targetParent.applicationId,
      flagId: targetParent.id,
      environmentIdBySourceId,
      variationIdBySourceId,
      segmentIdBySourceId,
    },
  };
}

function createRulesService({ repositories, withTransaction, services }: ServiceDependencies<'rulesService'>) {
  const service = {
    createRule: async (payload: CreateRulePayload, actorId: string) => {
      validateRuleConditions(payload.conditions);
      await preAuthorizeCreate(services.authorizationService.assertCanWrite, actorId, payload);

      return withTransaction((repos) => createRuleInTx(repos, payload, actorId));
    },

    createMany: async (payload: CreateRulePayload[], actorId: string) => {
      payload.forEach((rule, index) => {
        validateRuleConditions(rule.conditions, `${index}.conditions`);
      });

      // Authorize every referenced id across the batch upfront so a partially-authorized batch
      // can never commit some items before rejecting a later one.
      await services.authorizationService.assertCanWrite(actorId, 'environment', [
        ...new Set(payload.map((r) => r.environmentId)),
      ]);

      const segmentIds = [...new Set(payload.filter(isCreateSegmentRule).map((r) => r.segmentId))];
      if (segmentIds.length) await services.authorizationService.assertCanWrite(actorId, 'segment', segmentIds);

      const flagRules = payload.filter(isCreateFeatureFlagRule);
      const flagIds = [...new Set(flagRules.map((r) => r.flagId))];
      if (flagIds.length) await services.authorizationService.assertCanWrite(actorId, 'featureFlag', flagIds);

      const variationIds = [
        ...new Set(flagRules.map((r) => r.serveVariationId).filter((id): id is string => Boolean(id))),
      ];
      if (variationIds.length) await services.authorizationService.assertCanWrite(actorId, 'variation', variationIds);

      return withTransaction(async (repos) => {
        const rules = [];
        for (const rule of payload) {
          rules.push(await createRuleInTx(repos, rule, actorId));
        }
        return rules;
      });
    },

    duplicateManyRules: async (payload: DuplicateManyRulesPayload, actorId: string) => {
      if (!payload.sourceRulesIds.length) return [];

      if (new Set(payload.sourceRulesIds).size !== payload.sourceRulesIds.length) {
        throw new ValidationError({ message: 'Source rule IDs must be unique.' });
      }

      return withTransaction(async (repos, services) => {
        const duplicateRulesData = await getDuplicateRulesData(
          repos,
          payload.sourceRulesIds,
          payload.targetRulesParentId,
        );
        const targetRules = buildDuplicateRules(duplicateRulesData);

        return services.rulesService.createMany(targetRules, actorId);
      });
    },

    listRules: async (params: ServiceListParams<RulesSelect, RulesFilters>) => {
      const [rulesResult, countResult] = await Promise.all([
        repositories.rulesRepository.list({
          filters: params.filters,
          pagination: {
            limit: params.pagination.rows,
            offset: (params.pagination.page - 1) * params.pagination.rows,
          },
          sort: {
            direction: params.sort.direction,
            field: params.sort.field,
          },
        }),
        repositories.rulesRepository.count(params.filters),
      ]);
      const baseResponse = {
        data: [],
        metadata: {
          page: params.pagination.page,
          records: rulesResult.length,
          rows: params.pagination.rows,
          totalPages: params.pagination.rows > 0 ? Math.ceil(countResult / params.pagination.rows) : 0,
          totalRecords: countResult,
        },
      };

      if (!rulesResult.length) {
        return baseResponse;
      }

      return {
        ...baseResponse,
        data: rulesResult,
      };
    },

    updateMany: async (payload: RulesUpdate[], actorId: string) => {
      payload.forEach((rule, index) => {
        validateRuleConditions(rule.conditions, `${index}.conditions`);
      });

      await services.authorizationService.assertCanWrite(
        actorId,
        'rule',
        payload.map((p) => p.id),
      );

      return withTransaction(async (repos) => {
        const rules = [];
        for (const { id, ...rule } of payload) {
          rules.push(await updateRuleInTx(repos, id, rule, actorId));
        }
        return rules;
      });
    },

    deleteMany: async (ids: string[], actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'rule', ids);

      return withTransaction(async (repos) => {
        const rules = await repos.rulesRepository.hardDeleteMany(ids);
        await Promise.all(
          rules.map(async (rule) => {
            if (rule.flagId) {
              const featureFlag = await repos.featureFlagsRepository.getById(rule.flagId);

              await repos.logsRepository.create({
                action: ActionType.Delete,
                actorId,
                applicationId: featureFlag.applicationId,
                environmentId: rule.environmentId,
                subjectId: rule.id,
                subjectKey: rule.key,
                subjectType: SubjectType.Rule,
                newData: null,
                oldData: rule,
              });
            } else if (rule.segmentId) {
              const segment = await repos.segmentsRepository.getById(rule.segmentId);

              await repos.logsRepository.create({
                action: ActionType.Delete,
                actorId,
                applicationId: segment.applicationId,
                environmentId: rule.environmentId,
                subjectId: rule.id,
                subjectKey: rule.key,
                subjectType: SubjectType.Rule,
                newData: null,
                oldData: rule,
              });
            }
          }),
        );

        return rules;
      });
    },

    duplicateRule: async (payload: DuplicateRulePayload, actorId: string) => {
      return withTransaction(async (repos, services) => {
        const rule = await repos.rulesRepository.getById(payload.existingRuleId);

        if (!rule.flagId) {
          throw new ValidationError({
            message: 'Rule does not belong to a feature flag',
            detail:
              'The rule must belong to a feature flag in order to be duplicated. Non-feature flag rules cannot be duplicated.',
          });
        }

        const existingRuleByKey = await repos.rulesRepository.count({
          keys: [payload.newRuleKey],
          environmentIds: [payload.toEnvironmentId],
          flagIds: [rule.flagId],
        });

        if (existingRuleByKey) {
          throw new ValidationError({
            message: 'Rule key already exists in the target environment',
            detail: 'A rule with the same key already exists in the target environment.',
            errors: [{ field: 'newRuleKey', code: FieldErrorCode.Duplicate }],
          });
        }

        const flagRules = await repos.rulesRepository.list({
          filters: {
            flagIds: [rule.flagId],
            environmentIds: [payload.toEnvironmentId],
          },
          pagination: {
            limit: PAGINATION_NO_LIMIT,
            offset: 0,
          },
          sort: {
            field: 'orderPosition',
            direction: ColumnSortingDirection.DESC,
          },
        });
        const nextOrderPosition = flagRules.length ? flagRules[0].orderPosition + 1 : 0;
        let serve: CreateRulePayload['serve'];

        if (rule.serveFractionalId) {
          const fractional = await repos.fractionalsRepository.getById(rule.serveFractionalId);
          serve = {
            type: RuleServeType.Fractional,
            action: RulesServeAction.Create,
            value: {
              type: fractional.type,
              var: fractional.var,
              weights: fractional.weights,
            },
          };
        }

        const newRule = {
          conditions: rule.conditions,
          environmentId: payload.toEnvironmentId,
          flagId: rule.flagId as string,
          key: payload.newRuleKey,
          orderPosition: nextOrderPosition,
          serveFractionalId: null,
          serveVariationId: rule.serveVariationId,
          serve,
        };

        return services.rulesService.createRule(newRule, actorId);
      });
    },

    updateRule: async (id: string, payload: UpdateRulePayload, actorId: string) => {
      validateRuleConditions(payload.conditions);
      await services.authorizationService.assertCanWrite(actorId, 'rule', id);

      return withTransaction((repos) => updateRuleInTx(repos, id, payload, actorId));
    },
  };

  return service;
}

async function preAuthorizeCreate(
  assertCanWrite: AssertCanWrite,
  actorId: string,
  payload: CreateRulePayload,
): Promise<void> {
  await assertCanWrite(actorId, 'environment', payload.environmentId);

  if (isCreateSegmentRule(payload)) {
    await assertCanWrite(actorId, 'segment', payload.segmentId);
  } else if (isCreateFeatureFlagRule(payload)) {
    await assertCanWrite(actorId, 'featureFlag', payload.flagId);
    if (payload.serveVariationId) {
      await assertCanWrite(actorId, 'variation', payload.serveVariationId);
    }
  }
}

async function createRuleInTx(repos: Repositories, payload: CreateRulePayload, actorId: string) {
  const { serve, ...ruleData } = payload;

  if (isCreateSegmentRule(ruleData)) {
    const [environment, segment] = await Promise.all([
      repos.environmentsRepository.findById(ruleData.environmentId),
      repos.segmentsRepository.findById(ruleData.segmentId),
    ]);

    if (!environment) {
      throw new UnprocessableError({
        message: `Environment not found for environmentId ${ruleData.environmentId}`,
        detail: 'The referenced environment does not exist.',
        errors: [{ field: 'environmentId', code: FieldErrorCode.NotFound }],
        context: { environmentId: ruleData.environmentId },
      });
    }
    if (!segment) {
      throw new UnprocessableError({
        message: `Segment not found for segmentId ${ruleData.segmentId}`,
        detail: 'The referenced segment does not exist.',
        errors: [{ field: 'segmentId', code: FieldErrorCode.NotFound }],
        context: { segmentId: ruleData.segmentId },
      });
    }
    if (segment.applicationId !== environment.applicationId) {
      throw new UnprocessableError({
        message: 'Segment and environment must belong to the same application',
        detail: 'Segment and environment must belong to the same application.',
        errors: [{ field: 'segmentId', code: FieldErrorCode.Invalid }],
        context: { segmentId: ruleData.segmentId, environmentId: ruleData.environmentId },
      });
    }

    const rule = await repos.rulesRepository.create(ruleData);

    await repos.logsRepository.create({
      action: ActionType.Create,
      actorId,
      applicationId: segment.applicationId,
      environmentId: ruleData.environmentId,
      subjectId: rule.id,
      subjectKey: rule.key,
      subjectType: SubjectType.Rule,
      newData: rule,
      oldData: null,
    });

    return rule;
  }

  if (isCreateFeatureFlagRule(ruleData)) {
    let fractionalId = null;

    const flagEnvironment = await repos.flagEnvironmentsRepository.findByFlagIdAndEnvironmentId(
      ruleData.flagId,
      ruleData.environmentId,
    );

    if (!flagEnvironment) {
      throw new UnprocessableError({
        message: `Flag environment not found for flagId ${ruleData.flagId} and environmentId ${ruleData.environmentId}`,
        detail: 'The feature flag is not configured for this environment.',
        errors: [
          { field: 'flagId', code: FieldErrorCode.NotFound },
          { field: 'environmentId', code: FieldErrorCode.NotFound },
        ],
        context: { flagId: ruleData.flagId, environmentId: ruleData.environmentId },
      });
    }

    const ruleExists = await repos.rulesRepository.exists({
      environmentIds: [ruleData.environmentId],
      flagIds: [ruleData.flagId],
      keys: [ruleData.key],
    });

    if (ruleExists) {
      throw new ConflictError({
        message: `Rule with key ${ruleData.key} already exists for flagId ${ruleData.flagId} and environmentId ${ruleData.environmentId}`,
        detail: 'A rule with this key already exists for this feature flag and environment.',
        errors: [{ field: 'key', code: FieldErrorCode.Duplicate }],
        context: { key: ruleData.key, flagId: ruleData.flagId, environmentId: ruleData.environmentId },
      });
    }

    // Reject reuse of a fractional already attached to a rule (proxy for team-ownership until
    // fractionals become first-class).
    if (ruleData.serveFractionalId) {
      const attached = await repos.rulesRepository.exists({
        serveFractionalIds: [ruleData.serveFractionalId],
      });
      if (attached) {
        throw new UnprocessableError({
          message: 'Cannot reuse a fractional that is already attached to another rule',
          detail: 'This fractional rollout is already attached to another rule.',
          errors: [{ field: 'serveFractionalId', code: FieldErrorCode.Duplicate }],
          context: { serveFractionalId: ruleData.serveFractionalId },
        });
      }
    }

    if (!serve && !(ruleData.serveFractionalId || ruleData.serveVariationId)) {
      throw new ValidationError({
        message: 'Either serve, serveFractionalId, or serveVariationId must be provided',
        detail: 'Either serve, serveFractionalId, or serveVariationId must be provided.',
        errors: [{ field: 'serve', code: FieldErrorCode.Required }],
      });
    }

    if (serve) {
      if (ruleData.serveFractionalId || ruleData.serveVariationId) {
        throw new ValidationError({
          message: 'Cannot provide both serve and serveFractionalId or serveVariationId',
          detail: 'Provide either serve or a serve id, not both.',
          errors: [{ field: 'serve', code: FieldErrorCode.Invalid }],
        });
      }

      if (serve.type === RuleServeType.Fractional) {
        if (serve.action === RulesServeAction.Create) {
          const fractional = await repos.fractionalsRepository.create(serve.value);

          fractionalId = fractional.id;
        } else {
          throw new ValidationError({
            message: `Invalid action for ${RuleServeType.Fractional} serve type when creating a rule: ${serve.action}`,
            detail: `Only "${RulesServeAction.Create}" is allowed when creating a rule.`,
            errors: [{ field: 'serve.action', code: FieldErrorCode.Invalid }],
          });
        }
      } else {
        throw new ValidationError({
          message: `Invalid serve type when creating a rule: ${serve.type}`,
          detail: `Only "${RuleServeType.Fractional}" is allowed when creating a rule.`,
          errors: [{ field: 'serve.type', code: FieldErrorCode.Invalid }],
        });
      }
    }

    if (ruleData.serveFractionalId) {
      const fractional = await repos.fractionalsRepository.findById(ruleData.serveFractionalId);

      if (!fractional) {
        throw new UnprocessableError({
          message: `Fractional with id ${ruleData.serveFractionalId} not found`,
          detail: 'The referenced fractional rollout does not exist.',
          errors: [{ field: 'serveFractionalId', code: FieldErrorCode.NotFound }],
          context: { serveFractionalId: ruleData.serveFractionalId },
        });
      }
    }

    if (ruleData.serveVariationId) {
      const variation = await repos.flagVariationsRepository.findById(ruleData.serveVariationId);

      if (!variation) {
        throw new UnprocessableError({
          message: `Variation with id ${ruleData.serveVariationId} not found`,
          detail: 'The referenced variation does not exist.',
          errors: [{ field: 'serveVariationId', code: FieldErrorCode.NotFound }],
          context: { serveVariationId: ruleData.serveVariationId },
        });
      }
      if (variation.flagId !== ruleData.flagId) {
        throw new UnprocessableError({
          message: 'Variation must belong to the rule flag',
          detail: 'The variation must belong to this feature flag.',
          errors: [{ field: 'serveVariationId', code: FieldErrorCode.Invalid }],
          context: { serveVariationId: ruleData.serveVariationId, flagId: ruleData.flagId },
        });
      }
    }

    const data = {
      ...ruleData,
      serveFractionalId: ruleData.serveFractionalId ?? fractionalId,
      serveVariationId: ruleData.serveVariationId ?? null,
    };

    const rule = await repos.rulesRepository.create(data);
    const [newData] = await addSegmentKeysToRuleConditions([rule], repos);

    await repos.logsRepository.create({
      action: ActionType.Create,
      actorId,
      applicationId: flagEnvironment.flag.applicationId,
      environmentId: flagEnvironment.environmentId,
      subjectId: rule.id,
      subjectKey: rule.key,
      subjectType: SubjectType.Rule,
      newData,
      oldData: null,
    });

    return rule;
  }

  throw new ValidationError({
    message: 'Either segmentId or flagId must be provided to create a rule',
    detail: 'Either segmentId or flagId must be provided.',
  });
}

async function updateRuleInTx(repos: Repositories, id: string, payload: UpdateRulePayload, actorId: string) {
  const { serve, ...ruleData } = payload;
  const existingRule = await repos.rulesRepository.getById(id);

  // Same bridge as create. Runs before `serve` processing so it only guards the raw payload;
  // `serve.action = Create` writes a fresh (orphan) id below.
  if (
    isUpdateFeatureFlagRule(ruleData) &&
    ruleData.serveFractionalId != null &&
    ruleData.serveFractionalId !== existingRule.serveFractionalId
  ) {
    const attached = await repos.rulesRepository.exists({
      serveFractionalIds: [ruleData.serveFractionalId],
    });
    if (attached) {
      throw new UnprocessableError({
        message: 'Cannot reuse a fractional that is already attached to another rule',
        detail: 'This fractional rollout is already attached to another rule.',
        errors: [{ field: 'serveFractionalId', code: FieldErrorCode.Duplicate }],
        context: { ruleId: id },
      });
    }
  }

  if (serve) {
    if (!isUpdateFeatureFlagRule(ruleData)) {
      throw new ValidationError({
        message: 'Serve can only be provided for feature flag rule updates',
        detail: 'Serve can only be provided for feature flag rules.',
        errors: [{ field: 'serve', code: FieldErrorCode.Invalid }],
      });
    }

    if (ruleData.serveFractionalId || ruleData.serveVariationId) {
      throw new ValidationError({
        message: 'Cannot provide both serve and serveFractionalId or serveVariationId',
        detail: 'Provide either serve or a serve id, not both.',
        errors: [{ field: 'serve', code: FieldErrorCode.Invalid }],
      });
    }

    if (serve.type === RuleServeType.Fractional) {
      if (serve.action === RulesServeAction.Create) {
        const fractional = await repos.fractionalsRepository.create(serve.value);

        ruleData.serveFractionalId = fractional.id;
      } else if (serve.action === RulesServeAction.Update) {
        // serve.id must be the fractional already attached to this rule.
        if (serve.id !== existingRule.serveFractionalId) {
          throw new UnprocessableError({
            message: 'Fractional does not belong to this rule',
            detail: 'The fractional rollout does not belong to this rule.',
            errors: [{ field: 'serve.id', code: FieldErrorCode.Invalid }],
            context: { ruleId: id, serveId: serve.id },
          });
        }
        await repos.fractionalsRepository.updateById(serve.id, serve.value);
      } else {
        throw new ValidationError({
          message: `Invalid action for ${RuleServeType.Fractional} serve type when updating a rule`,
          detail: `Only "${RulesServeAction.Create}" or "${RulesServeAction.Update}" are allowed when updating a rule.`,
          errors: [{ field: 'serve.action', code: FieldErrorCode.Invalid }],
        });
      }
    } else {
      throw new ValidationError({
        message: `Invalid serve type when updating a rule: ${serve.type}`,
        detail: `Only "${RuleServeType.Fractional}" is allowed when updating a rule.`,
        errors: [{ field: 'serve.type', code: FieldErrorCode.Invalid }],
      });
    }
  }

  if (isUpdateFeatureFlagRule(ruleData) && ruleData.serveFractionalId != null) {
    const fractional = await repos.fractionalsRepository.findById(ruleData.serveFractionalId);

    if (!fractional) {
      throw new UnprocessableError({
        message: `Fractional with id ${ruleData.serveFractionalId} not found`,
        detail: 'The referenced fractional rollout does not exist.',
        errors: [{ field: 'serveFractionalId', code: FieldErrorCode.NotFound }],
        context: { serveFractionalId: ruleData.serveFractionalId },
      });
    }
  }

  if (isUpdateFeatureFlagRule(ruleData) && ruleData.serveVariationId) {
    const variation = await repos.flagVariationsRepository.findById(ruleData.serveVariationId);

    if (!variation) {
      throw new UnprocessableError({
        message: `Variation with id ${ruleData.serveVariationId} not found`,
        detail: 'The referenced variation does not exist.',
        errors: [{ field: 'serveVariationId', code: FieldErrorCode.NotFound }],
        context: { serveVariationId: ruleData.serveVariationId },
      });
    }
    if (variation.flagId !== existingRule.flagId) {
      throw new UnprocessableError({
        message: 'Variation must belong to the rule flag',
        detail: 'The variation must belong to this feature flag.',
        errors: [{ field: 'serveVariationId', code: FieldErrorCode.Invalid }],
        context: { serveVariationId: ruleData.serveVariationId, flagId: existingRule.flagId },
      });
    }
  }

  const rule = await repos.rulesRepository.updateById(id, ruleData);

  if (rule.flagId) {
    const featureFlag = await repos.featureFlagsRepository.getById(rule.flagId);
    const [newData, oldData] = await addSegmentKeysToRuleConditions([rule, existingRule], repos);

    await repos.logsRepository.create({
      action: ActionType.Edit,
      actorId,
      applicationId: featureFlag.applicationId,
      environmentId: rule.environmentId,
      subjectId: rule.id,
      subjectKey: rule.key,
      subjectType: SubjectType.Rule,
      newData,
      oldData,
    });
  } else if (rule.segmentId) {
    const segment = await repos.segmentsRepository.getById(rule.segmentId);

    await repos.logsRepository.create({
      action: ActionType.Edit,
      actorId,
      applicationId: segment.applicationId,
      environmentId: rule.environmentId,
      subjectId: rule.id,
      subjectKey: rule.key,
      subjectType: SubjectType.Rule,
      newData: rule,
      oldData: existingRule,
    });
  }

  return rule;
}

function isCreateSegmentRule(data: RulesCreate): data is CreateSegmentRulePayload {
  return 'segmentId' in data && !!data.segmentId;
}

function isCreateFeatureFlagRule(data: RulesCreate): data is CreateFeatureFlagRulePayload {
  return 'flagId' in data && !!data.flagId;
}

function isUpdateFeatureFlagRule(data: UpdateRuleData): data is UpdateFeatureFlagRuleData {
  return 'serveFractionalId' in data || 'serveVariationId' in data;
}

async function addSegmentKeysToRuleConditions(rules: RulesSelectJoined[], repositories: Repositories) {
  let updatedRules = [...rules];
  const conditionSegmentIds = rules.flatMap((rule) =>
    Array.from(
      rule.conditions.reduce((segmentIds, condition) => {
        if (condition.type === RuleConditionType.Segment) {
          segmentIds.add(condition.segmentId);
        }
        return segmentIds;
      }, new Set<string>()),
    ),
  );

  if (conditionSegmentIds.length) {
    const segments = await repositories.segmentsRepository.list({
      filters: { segmentIds: conditionSegmentIds },
      pagination: { offset: 0, limit: PAGINATION_NO_LIMIT },
    });
    const segmentKeyById = new Map(segments.map((segment) => [segment.id, segment.key]));

    updatedRules = updatedRules.map((rule) => ({
      ...rule,
      conditions: rule.conditions.map((condition) => {
        if (condition.type !== RuleConditionType.Segment) {
          return condition;
        }

        const segmentKey = segmentKeyById.get(condition.segmentId);

        return segmentKey ? { ...condition, segmentKey } : condition;
      }),
    }));
  }

  return updatedRules;
}

export default createRulesService;
