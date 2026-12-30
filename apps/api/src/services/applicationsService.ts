// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APPLICATION_NAME_MAX_LENGTH } from 'shared-constants';
import { listById } from 'shared-utils';
import { ActionType, EnvironmentKey, FieldErrorCode, IdentityMode, SubjectType } from 'shared-types';

import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import type { With } from '../types/common.js';
import type { ApplicationInsert, ApplicationSelect } from 'repositories/applicationsRepository.js';
import type { Repositories } from 'utils/createRepositories.js';
import { ApplicationsModeLocalError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';
import { APPLICATION_NAME_PATTERN } from '../schemas/applications.js';
import { assertLocallyManaged } from '../utils/identityModes.js';

export type ApplicationsService = ReturnType<typeof createApplicationsService>;

interface ListApplicationsWith extends With {
  teams: boolean;
}

interface ListApplicationFilters {
  teamIds?: string[];
}

interface SyncedApplication {
  externalId: string;
  name: string;
  teamExternalId: string;
  description?: string | null;
}

interface SyncApplicationsParams {
  source: string;
  applications: SyncedApplication[];
  dryRun: boolean;
}

export const SyncResult = {
  Created: 'created',
  Updated: 'updated',
  Unchanged: 'unchanged',
  Skipped: 'skipped',
} as const;

export const SyncSkipReason = {
  TeamMissing: 'team_missing',
  NameTaken: 'name_taken',
  NameInvalid: 'name_invalid',
  NameChanged: 'name_changed',
} as const;

type SyncSkipReason = (typeof SyncSkipReason)[keyof typeof SyncSkipReason];

type RowPlan =
  | { result: typeof SyncResult.Unchanged }
  | { result: typeof SyncResult.Skipped; reason: SyncSkipReason }
  | { result: typeof SyncResult.Created; teamId: string }
  | { result: typeof SyncResult.Updated; changes: Partial<ApplicationInsert> };

type SyncRowResult =
  | { externalId: string; result: Exclude<RowPlan['result'], typeof SyncResult.Skipped> }
  | { externalId: string; result: typeof SyncResult.Skipped; reason: SyncSkipReason };

// Keeps each batch's audit insert well under Postgres's 65,535 bind parameters.
const CREATE_BATCH_SIZE = 1000;
const applicationNameRegex = new RegExp(APPLICATION_NAME_PATTERN);

const isValidApplicationName = (name: string) =>
  name.length <= APPLICATION_NAME_MAX_LENGTH && applicationNameRegex.test(name);

/**
 * Decides what a sync does with one row, from the current state alone. `teamId` is the owning team's, if it can own
 * applications. `takenNames` holds every name in use, including deleted applications' and this sync's new ones.
 */
export function planRow(
  sent: SyncedApplication,
  current: ApplicationSelect | undefined,
  teamId: string | undefined,
  takenNames: ReadonlySet<string>,
): RowPlan {
  // A deleted application stays deleted; sync never brings one back.
  if (current?.deletedAt) {
    return { result: SyncResult.Unchanged };
  }
  if (current && current.name !== sent.name) {
    return { result: SyncResult.Skipped, reason: SyncSkipReason.NameChanged };
  }
  if (!current && !isValidApplicationName(sent.name)) {
    return { result: SyncResult.Skipped, reason: SyncSkipReason.NameInvalid };
  }
  if (!teamId) {
    return { result: SyncResult.Skipped, reason: SyncSkipReason.TeamMissing };
  }
  if (!current) {
    return takenNames.has(sent.name)
      ? { result: SyncResult.Skipped, reason: SyncSkipReason.NameTaken }
      : { result: SyncResult.Created, teamId };
  }

  const changes = {
    ...(current.teamId !== teamId ? { teamId } : {}),
    ...(!current.description && sent.description ? { description: sent.description } : {}),
  };

  return Object.keys(changes).length ? { result: SyncResult.Updated, changes } : { result: SyncResult.Unchanged };
}

function assertUniqueExternalIds(incoming: SyncedApplication[]) {
  const seen = new Set<string>();

  for (const [index, { externalId }] of incoming.entries()) {
    if (seen.has(externalId)) {
      throw new ValidationError({
        message: 'Sync refused: an externalId appears twice',
        detail: 'Each externalId may appear only once.',
        errors: [{ field: `applications.${index}.externalId`, code: FieldErrorCode.Duplicate }],
        context: { externalId },
      });
    }
    seen.add(externalId);
  }
}

/** Reads what the rows match and plans every row, without writing. */
async function planSync(repos: Repositories, incoming: SyncedApplication[]) {
  const existing = await repos.applicationsRepository.listByExternalIdsOrNames(
    incoming.map((app) => app.externalId),
    // Only a valid name can become a new application's, and an invalid one may not be storable at all.
    incoming.map((app) => app.name).filter(isValidApplicationName),
  );
  const teams = await repos.teamsRepository.listWithScimGroupByExternalIds(incoming.map((app) => app.teamExternalId));
  const byExternalId = new Map(existing.map((app) => [app.externalId, app]));
  const teamByExternalId = new Map(teams.map((team) => [team.externalId, team]));
  const takenNames = new Set(existing.map((app) => app.name));
  const results: SyncRowResult[] = [];
  const creates: ApplicationInsert[] = [];
  const updates: { current: (typeof existing)[number]; changes: Partial<ApplicationInsert>; teamName?: string }[] = [];

  for (const sent of incoming) {
    const { externalId } = sent;
    const current = byExternalId.get(externalId);
    const team = teamByExternalId.get(sent.teamExternalId);
    const plan = planRow(sent, current, team?.id, takenNames);

    if (plan.result === SyncResult.Created) {
      creates.push({ externalId, name: sent.name, teamId: plan.teamId, description: sent.description || null });
      takenNames.add(sent.name);
    } else if (plan.result === SyncResult.Updated && current) {
      updates.push({ current, changes: plan.changes, teamName: team?.name });
    }

    results.push(
      plan.result === SyncResult.Skipped
        ? { externalId, result: plan.result, reason: plan.reason }
        : { externalId, result: plan.result },
    );
  }

  return { results, creates, updates };
}

/** Creates applications with a development and a production environment each, and audits them. */
async function createWithEnvironments(repos: Repositories, payloads: ApplicationInsert[], actorId: string) {
  const created = await repos.applicationsRepository.createMany(payloads);

  await repos.environmentsRepository.createMany(
    created.flatMap((application) => [
      { applicationId: application.id, key: EnvironmentKey.Development },
      { applicationId: application.id, key: EnvironmentKey.Production },
    ]),
  );
  await repos.logsRepository.createMany(
    created.map((application) => ({
      action: ActionType.Create,
      actorId,
      applicationId: application.id,
      newData: application,
      oldData: null,
      subjectId: application.id,
      subjectKey: application.name,
      subjectType: SubjectType.Application,
    })),
  );

  return created;
}

async function updateWithAudit(
  repos: Repositories,
  previous: Record<string, unknown> | null,
  id: string,
  payload: Partial<ApplicationInsert>,
  actorId: string,
  teamName = previous?.teamName,
) {
  const application = await repos.applicationsRepository.updateById(id, payload);

  if (!application) {
    throw new NotFoundError({ message: 'Application not found', detail: 'Application not found.', context: { id } });
  }

  await repos.logsRepository.create({
    action: ActionType.Edit,
    actorId,
    applicationId: application.id,
    // updateById doesn't join the team, and the audit log shows the owner by name.
    newData: { ...application, teamName },
    oldData: previous,
    subjectId: application.id,
    subjectKey: application.name,
    subjectType: SubjectType.Application,
  });

  return application;
}

function createApplicationsService({
  repositories,
  withTransaction,
  services,
  identityModes,
}: ServiceDependencies<'applicationsService'>) {
  return {
    listApplications: async (
      params: ServiceListParams<ApplicationSelect, ListApplicationFilters, ListApplicationsWith>,
    ) => {
      const [applicationsResult, countResult] = await Promise.all([
        repositories.applicationsRepository.list({
          filters: {
            teamIds: params.filters?.teamIds,
          },
          pagination: {
            limit: params.pagination.rows,
            offset: (params.pagination.page - 1) * params.pagination.rows,
          },
          sort: {
            direction: params.sort.direction,
            field: params.sort.field,
          },
        }),
        repositories.applicationsRepository.count({ teamIds: params.filters?.teamIds }),
      ]);
      const baseResponse = {
        data: [],
        metadata: {
          page: params.pagination.page,
          records: applicationsResult.length,
          rows: params.pagination.rows,
          totalPages: params.pagination.rows > 0 ? Math.ceil(countResult / params.pagination.rows) : 0,
          totalRecords: countResult,
        },
      };

      if (!applicationsResult.length) {
        return baseResponse;
      }

      if (params.with?.teams) {
        const applicationIds = applicationsResult.map((app) => app.teamId);
        const teams = await repositories.teamsRepository.list({
          filters: { applicationIds: applicationIds },
          pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
        });
        const teamsById = listById(teams);
        const data = applicationsResult.map((application) => ({
          ...application,
          team: teamsById[application.teamId],
        }));

        return {
          ...baseResponse,
          data,
        };
      }

      return {
        ...baseResponse,
        data: applicationsResult,
      };
    },
    createApplication: async (payload: Pick<ApplicationInsert, 'name' | 'description' | 'teamId'>, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'team', payload.teamId);
      assertLocallyManaged(identityModes, 'applications');

      // A taken name fails the insert's unique constraint, which createMany maps to a 409.
      const [application] = await withTransaction((repos) => createWithEnvironments(repos, [payload], actorId));

      return application;
    },

    /**
     * Creates applications and moves them between teams to match a registry's list, matched on `externalId`. Never
     * renames, since the name is the application's flagd `flagSetId`. Never deletes, and never overwrites a
     * description someone set. All writes commit in one transaction. A dry run plans the same way and writes nothing.
     */
    syncApplications: async ({ source, applications: incoming, dryRun }: SyncApplicationsParams) => {
      if (identityModes.applications !== IdentityMode.External) {
        throw new ApplicationsModeLocalError({
          message: 'Sync refused: IDENTITY_APPLICATIONS_MODE is local',
          detail: 'Applications are managed in Flag Controller. Set IDENTITY_APPLICATIONS_MODE=external to sync them.',
          context: { source },
        });
      }

      assertUniqueExternalIds(incoming);

      const actorId = `system:sync:${source}`;
      const results = dryRun
        ? (await planSync(repositories, incoming)).results
        : await withTransaction(async (repos) => {
            await repos.applicationsRepository.lockSync();
            const { results, creates, updates } = await planSync(repos, incoming);

            for (let start = 0; start < creates.length; start += CREATE_BATCH_SIZE) {
              await createWithEnvironments(repos, creates.slice(start, start + CREATE_BATCH_SIZE), actorId);
            }
            for (const { current, changes, teamName } of updates) {
              await updateWithAudit(repos, current, current.id, changes, actorId, teamName);
            }

            return results;
          });
      const counts = { created: 0, updated: 0, unchanged: 0, skipped: 0 };

      for (const { result } of results) {
        counts[result] += 1;
      }

      return { dryRun, counts, results };
    },

    findById: async (id: string) => {
      const application = await repositories.applicationsRepository.findById(id);

      if (!application) {
        throw new NotFoundError({
          message: 'Application not found',
          detail: 'Application not found.',
          context: { id },
        });
      }

      return application;
    },

    getApplicationByName: async (name: string) => {
      const application = await repositories.applicationsRepository.getByName(name);

      return application;
    },

    // Open in either mode: the identity provider owns an application's name and team, not its description.
    updateApplication: async (id: string, payload: Pick<ApplicationInsert, 'description'>, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'application', id);

      const existingApplication = await repositories.applicationsRepository.findById(id);

      return withTransaction((repos) => updateWithAudit(repos, existingApplication, id, payload, actorId));
    },

    deleteApplication: async (applicationId: string, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'application', applicationId);
      assertLocallyManaged(identityModes, 'applications');

      const existingApplication = await repositories.applicationsRepository.findById(applicationId);

      if (!existingApplication) {
        throw new NotFoundError({
          message: 'Application not found',
          detail: 'Application not found.',
          context: { id: applicationId },
        });
      }

      return withTransaction(async (repos) => {
        const environments = await repos.environmentsRepository.list({
          filters: { applicationId },
          pagination: {
            offset: 0,
            limit: PAGINATION_NO_LIMIT,
          },
        });
        const featureFlags =
          (await repos.featureFlagsRepository.list({
            filters: { applicationIds: [applicationId], include: { archived: true } },
            pagination: {
              offset: 0,
              limit: PAGINATION_NO_LIMIT,
            },
          })) ?? [];
        const segments =
          (await repos.segmentsRepository.list({
            filters: { applicationIds: [applicationId] },
            pagination: {
              offset: 0,
              limit: PAGINATION_NO_LIMIT,
            },
          })) ?? [];
        const rules = environments.length
          ? await repos.rulesRepository.list({
              filters: { environmentIds: environments.map((environment) => environment.id) },
              pagination: {
                offset: 0,
                limit: PAGINATION_NO_LIMIT,
              },
            })
          : [];
        const deletedFeatureFlags = await repos.featureFlagsRepository.softDeleteMany(
          featureFlags.map((flag) => flag.id),
        );
        const deletedRules = await repos.rulesRepository.softDeleteMany(rules.map((rule) => rule.id));
        const deletedSegments = await repos.segmentsRepository.softDeleteMany(segments.map((segment) => segment.id));
        const application = await repos.applicationsRepository.softDeleteById(applicationId);
        const featureFlagLogs = deletedFeatureFlags.map((flag) => ({
          action: ActionType.Delete,
          actorId,
          applicationId,
          newData: null,
          oldData: flag,
          subjectId: flag.id,
          subjectKey: flag.key,
          subjectType: SubjectType.FeatureFlag,
        }));
        const ruleLogs = deletedRules.map((rule) => ({
          action: ActionType.Delete,
          actorId,
          applicationId,
          environmentId: rule.environmentId,
          newData: null,
          oldData: rule,
          subjectId: rule.id,
          subjectKey: rule.key,
          subjectType: SubjectType.Rule,
        }));
        const segmentLogs = deletedSegments.map((segment) => ({
          action: ActionType.Delete,
          actorId,
          applicationId,
          newData: null,
          oldData: segment,
          subjectId: segment.id,
          subjectKey: segment.key,
          subjectType: SubjectType.Segment,
        }));

        await repos.logsRepository.createMany([
          ...featureFlagLogs,
          ...ruleLogs,
          ...segmentLogs,
          {
            action: ActionType.Delete,
            actorId,
            applicationId,
            newData: null,
            oldData: existingApplication,
            subjectId: existingApplication.id,
            subjectKey: existingApplication.name,
            subjectType: SubjectType.Application,
          },
        ]);

        return application;
      });
    },
  };
}

export default createApplicationsService;
