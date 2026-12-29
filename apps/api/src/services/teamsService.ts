// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ActionType, SubjectType, TeamDeleteErrorCode } from 'shared-types';

import type { ListTeamsFilters } from 'repositories/teamsRepository.js';
import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import type { With } from '../types/common.js';
import type { teams } from 'db/schema/auth.js';
import { InternalError, NotFoundError, UnprocessableError } from '../errors/AppError.js';
import { PAGINATION_NO_LIMIT } from '../constants/pagination.js';
import { DEFAULT_ORGANIZATION } from '../constants/organizations.js';
import { assertLocallyManaged } from '../utils/identityModes.js';
import normalizeTeamName from '../utils/normalizeTeamName.js';

interface ListTeamsWith extends With {
  applications: boolean;
}

/**
 * A team the identity provider says the user is in. `groupId` is the SCIM Group it comes from, which never changes,
 * and `externalId` is how the provider names it.
 */
type ExternalTeam = { groupId: string; externalId: string; name: string };
type SkippedTeam = ExternalTeam & { reason: 'name_invalid' | 'name_taken' | 'external_id_taken' };
/** A Group's team, or why it has none. Callers keep these for the length of a SCIM request. */
export type SyncedTeam = { team: { id: string; name: string } } | { reason: SkippedTeam['reason'] };

export type TeamsService = ReturnType<typeof createTeamsService>;

function createTeamsService({
  repositories,
  services,
  withTransaction,
  identityModes,
}: ServiceDependencies<'teamsService'>) {
  const audit = (
    action: ActionType,
    team: { id: string; name: string },
    actorId: string,
    oldData: Record<string, unknown> | null,
    newData: Record<string, unknown> | null,
  ) =>
    repositories.logsRepository.create({
      action,
      actorId,
      applicationId: null,
      newData,
      oldData,
      subjectId: team.id,
      subjectKey: team.name,
      subjectType: SubjectType.Team,
    });

  /** Finds or creates the team the provider owns. Its name and external id are set at creation and never change. */
  const syncTeam = async (
    wanted: ExternalTeam,
    getOrganizationId: () => Promise<string>,
    actorId: string,
  ): Promise<SyncedTeam> => {
    const team = await repositories.teamsRepository.findByScimGroupId(wanted.groupId);
    if (team) {
      if (team.externalId !== wanted.externalId) {
        throw new UnprocessableError({
          message: `SCIM Group ${wanted.groupId} changed its externalId from ${team.externalId} to ${wanted.externalId}`,
          detail: `The Group's externalId can't change once its team exists. Set it back to "${team.externalId}".`,
          context: { teamId: team.id },
        });
      }
      return { team };
    }

    const name = normalizeTeamName(wanted.name);
    if (!name) {
      return { reason: 'name_invalid' };
    }
    const created = await repositories.teamsRepository.createExternal({
      organizationId: await getOrganizationId(),
      name,
      externalId: wanted.externalId,
      scimGroupId: wanted.groupId,
    });
    if (created) {
      await audit(ActionType.Create, created, actorId, null, { name });
      return { team: created };
    }

    // Another request created this Group's team first, or another team has the name or external id.
    const raced = await repositories.teamsRepository.findByScimGroupId(wanted.groupId);
    if (raced) {
      return { team: raced };
    }
    return {
      reason: (await repositories.teamsRepository.findByExternalId(wanted.externalId))
        ? 'external_id_taken'
        : 'name_taken',
    };
  };

  return {
    /**
     * Makes `teams` the teams SCIM puts the user in, creating them as needed. A membership made in Flag Controller
     * stays, and is never taken over. `synced` holds the teams already resolved in this SCIM request, by Group.
     * Returns the teams it couldn't create.
     */
    syncMemberships: async (params: {
      userId: string;
      teams: ExternalTeam[];
      actorId: string;
      synced: Map<string, SyncedTeam>;
    }) => {
      const { userId, actorId, synced } = params;
      let organizationId: Promise<string> | undefined;
      // SCIM refuses to provision users until the first sign-in creates the organization.
      const getOrganizationId = () =>
        (organizationId ??= repositories.organizationsRepository.getBySlug(DEFAULT_ORGANIZATION.slug).then((org) => {
          if (!org) {
            throw new InternalError({ message: 'The default organization does not exist' });
          }
          return org.id;
        }));

      const skipped: SkippedTeam[] = [];
      const wantedTeams = new Map<string, { id: string; name: string }>();
      for (const wanted of params.teams) {
        let result = synced.get(wanted.groupId);
        if (!result) {
          result = await syncTeam(wanted, getOrganizationId, actorId);
          synced.set(wanted.groupId, result);
        }
        if ('team' in result) {
          wantedTeams.set(result.team.id, result.team);
        } else {
          skipped.push({ ...wanted, reason: result.reason });
        }
      }

      const provisioned = await repositories.teamsRepository.listProvisionedTeams(userId);
      const toAdd = [...wantedTeams.values()].filter((team) => !provisioned.some(({ id }) => id === team.id));
      const toRemove = provisioned.filter((team) => !wantedTeams.has(team.id));

      if (!toAdd.length && !toRemove.length) {
        return skipped;
      }

      const [user] = await repositories.usersRepository.list({
        filters: { userIds: [userId] },
        pagination: { limit: 1, offset: 0 },
      });
      const member = user?.email ?? userId;
      // A user who is already a member is neither added nor audited.
      for (const team of toAdd) {
        if (await repositories.teamsRepository.addMember(team.id, userId, true)) {
          await audit(ActionType.Edit, team, actorId, { member: null }, { member });
        }
      }
      for (const team of toRemove) {
        if ((await repositories.teamsRepository.removeProvisionedMember(team.id, userId)).left) {
          await audit(ActionType.Edit, team, actorId, { member }, { member: null });
        }
      }

      return skipped;
    },
    addMembers: async (teamId: string, userIds: string[], actorUserId: string) => {
      await services.authorizationService.assertCanWrite(actorUserId, 'team', teamId);
      assertLocallyManaged(identityModes, 'teams');

      const uniqueUserIds = [...new Set(userIds)];

      return withTransaction(async (repos) => {
        const members = [];
        for (const userId of uniqueUserIds) {
          members.push(await repos.teamsRepository.addMember(teamId, userId));
        }

        return members;
      });
    },
    removeMember: async (teamId: string, userId: string, actorUserId: string) => {
      await services.authorizationService.assertCanWrite(actorUserId, 'team', teamId);
      assertLocallyManaged(identityModes, 'teams');

      const removed = await repositories.teamsRepository.removeMember(teamId, userId);
      if (!removed) {
        throw new NotFoundError({
          message: `Team member not found: ${userId} in ${teamId}`,
          detail: 'Team member not found.',
          context: { teamId, userId },
        });
      }

      return removed;
    },
    getTeamByName: async (teamName: string) => {
      const team = await repositories.teamsRepository.getByName(teamName);
      // teams.member_count is never kept up to date.
      const memberCount = await repositories.usersRepository.count({ filters: { teamIds: [team.id] } });

      return { ...team, memberCount };
    },
    listTeams: async (params: ServiceListParams<typeof teams.$inferSelect, ListTeamsFilters, ListTeamsWith>) => {
      const [teamsResult, countResult] = await Promise.all([
        repositories.teamsRepository.list({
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
        repositories.teamsRepository.count({ filters: params.filters }),
      ]);
      const baseResponse = {
        data: [],
        metadata: {
          page: params.pagination.page,
          records: teamsResult.length,
          rows: params.pagination.rows,
          totalPages: params.pagination.rows > 0 ? Math.ceil(countResult / params.pagination.rows) : 0,
          totalRecords: countResult,
        },
      };

      if (!teamsResult.length) {
        return baseResponse;
      }

      if (params.with?.applications) {
        const teamIds = teamsResult.map((team) => team.id);
        const applications = await repositories.applicationsRepository.list({
          filters: { teamIds: teamIds },
          pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
        });
        const data = teamsResult.map((team) => ({
          ...team,
          applications: applications.filter((app) => app.teamId === team.id),
        }));

        return {
          ...baseResponse,
          data,
        };
      }

      return {
        ...baseResponse,
        data: teamsResult,
      };
    },
    deleteTeam: async (teamId: string, userId: string, hard = false) => {
      await services.authorizationService.assertCanWrite(userId, 'team', teamId);
      assertLocallyManaged(identityModes, 'teams');

      const team = await repositories.teamsRepository.findById(teamId);
      if (!team) {
        throw new NotFoundError({
          message: `Team not found: ${teamId}`,
          detail: 'Team not found.',
          context: { teamId },
        });
      }

      const [applications, countResult] = await Promise.all([
        repositories.applicationsRepository.list({
          filters: { teamIds: [teamId] },
          pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 },
        }),
        repositories.teamsRepository.count({ filters: { organizationId: team.organizationId } }),
      ]);

      if (applications.length > 0) {
        throw new UnprocessableError({
          message: 'Cannot delete team with connected applications',
          detail: 'Cannot delete team with connected applications. Remove applications first.',
          context: { teamId, rule: TeamDeleteErrorCode.HasApplications },
        });
      }

      if (countResult <= 1) {
        throw new UnprocessableError({
          message: 'Cannot delete the only team in the organization',
          detail: 'Cannot delete the only team in the organization. Create another team first.',
          context: { teamId, rule: TeamDeleteErrorCode.LastTeam },
        });
      }

      if (hard) {
        return repositories.teamsRepository.hardDeleteById(teamId);
      }

      return repositories.teamsRepository.softDeleteById(teamId);
    },
  };
}

export default createTeamsService;
