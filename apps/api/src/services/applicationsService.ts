// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { listById } from 'shared-utils';
import { ActionType, EnvironmentKey, SubjectType } from 'shared-types';

import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import type { With } from '../types/common.js';
import type { ApplicationInsert, ApplicationSelect } from 'repositories/applicationsRepository.js';
import type { Repositories } from 'utils/createRepositories.js';
import { NotFoundError } from '../errors/AppError.js';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';
import { assertLocallyManaged } from '../utils/identityModes.js';

export type ApplicationsService = ReturnType<typeof createApplicationsService>;

interface ListApplicationsWith extends With {
  teams: boolean;
}

interface ListApplicationFilters {
  teamIds?: string[];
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
) {
  const application = await repos.applicationsRepository.updateById(id, payload);

  if (!application) {
    throw new NotFoundError({ message: 'Application not found', detail: 'Application not found.', context: { id } });
  }

  await repos.logsRepository.create({
    action: ActionType.Edit,
    actorId,
    applicationId: application.id,
    newData: application,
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

    updateApplication: async (id: string, payload: Partial<ApplicationInsert>, actorId: string) => {
      await services.authorizationService.assertCanWrite(actorId, 'application', id);
      assertLocallyManaged(identityModes, 'applications');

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
