// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode, IDENTITY_MANAGED_DETAILS, TeamDeleteErrorCode } from 'shared-types';

import type { TeamsService } from '../teamsService.js';
import { ForbiddenError, InternalError, NotFoundError, UnprocessableError } from '../../errors/AppError.js';
import { ColumnSortingDirection } from '../../types/common.js';
import {
  createServicesWithModes,
  createServiceWithMocks,
  mockAssertCanWrite,
  mockRepositories,
  notAMemberError,
} from 'test/testUtils.js';

describe('createTeamsService', () => {
  let service: TeamsService;

  const team = {
    createdAt: new Date(),
    deletedAt: null,
    id: 'team-1',
    externalId: null,
    scimGroupId: null,
    memberCount: 0,
    name: 'my-team',
    organizationId: 'org-1',
    updatedAt: new Date(),
  };

  beforeEach(() => {
    service = createServiceWithMocks.teams;
  });

  describe('listTeams', () => {
    it('fetches based on available params', async () => {
      const application = {
        id: '456',
        name: 'my-application',
        teamId: team.id,
        teamName: 'my-team',
        description: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        deletedAt: null,
      };
      const teamsResult = [team];
      const applicationsResult = [application];
      const countResult = 1;

      vi.mocked(mockRepositories.teamsRepository.list).mockResolvedValue(teamsResult);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue(applicationsResult);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(countResult);

      const result = await service.listTeams({
        pagination: { page: 1, rows: 10 },
        with: { applications: true },
        sort: { field: 'updatedAt', direction: ColumnSortingDirection.ASC },
      });

      expect(result).toEqual({
        data: [{ ...team, applications: [application] }],
        metadata: {
          page: 1,
          records: 1,
          rows: 10,
          totalPages: 1,
          totalRecords: 1,
        },
      });
    });

    it('returns early if no teams', async () => {
      const countResult = 0;

      vi.mocked(mockRepositories.teamsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(countResult);

      const result = await service.listTeams({
        pagination: { page: 1, rows: 10 },
        with: { applications: true },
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

    it('returns teams with no applications', async () => {
      const teamsResult = [team];
      const countResult = 1;

      vi.mocked(mockRepositories.teamsRepository.list).mockResolvedValue(teamsResult);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(countResult);

      const result = await service.listTeams({
        pagination: { page: 1, rows: 10 },
        sort: { field: 'updatedAt', direction: ColumnSortingDirection.ASC },
      });

      expect(result).toEqual({
        data: teamsResult,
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

  describe('deleteTeam', () => {
    it('soft-deletes a team successfully', async () => {
      vi.mocked(mockRepositories.teamsRepository.findById).mockResolvedValue(team);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(2);
      vi.mocked(mockRepositories.teamsRepository.softDeleteById).mockResolvedValue({
        ...team,
        deletedAt: new Date('2026-05-06T00:00:00Z'),
      });

      await service.deleteTeam('team-1', 'user-1');

      expect(mockRepositories.teamsRepository.softDeleteById).toHaveBeenCalledWith('team-1');
      expect(mockRepositories.teamsRepository.count).toHaveBeenCalledWith({ filters: { organizationId: 'org-1' } });
    });

    it('hard-deletes a team when hard option is true', async () => {
      vi.mocked(mockRepositories.teamsRepository.findById).mockResolvedValue(team);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(2);
      vi.mocked(mockRepositories.teamsRepository.hardDeleteById).mockResolvedValue(team);

      await service.deleteTeam('team-1', 'user-1', true);

      expect(mockRepositories.teamsRepository.hardDeleteById).toHaveBeenCalledWith('team-1');
      expect(mockRepositories.teamsRepository.softDeleteById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when team does not exist', async () => {
      vi.mocked(mockRepositories.teamsRepository.findById).mockResolvedValue(null);

      await expect(service.deleteTeam('team-1', 'user-1')).rejects.toThrow(NotFoundError);
    });

    it('throws UnprocessableError when team has connected applications', async () => {
      vi.mocked(mockRepositories.teamsRepository.findById).mockResolvedValue(team);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue([
        {
          id: 'app-1',
          name: 'app',
          teamId: 'team-1',
          teamName: 'my-team',
          description: null,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          deletedAt: null,
        },
      ]);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(2);

      await expect(service.deleteTeam('team-1', 'user-1')).rejects.toThrow(UnprocessableError);
      await expect(service.deleteTeam('team-1', 'user-1')).rejects.toMatchObject({
        context: { teamId: 'team-1', rule: TeamDeleteErrorCode.HasApplications },
      });
      expect(mockRepositories.teamsRepository.softDeleteById).not.toHaveBeenCalled();
    });

    it('throws UnprocessableError when team is the only team in the org', async () => {
      vi.mocked(mockRepositories.teamsRepository.findById).mockResolvedValue(team);
      vi.mocked(mockRepositories.applicationsRepository.list).mockResolvedValue([]);
      vi.mocked(mockRepositories.teamsRepository.count).mockResolvedValue(1);

      await expect(service.deleteTeam('team-1', 'user-1')).rejects.toThrow(UnprocessableError);
      await expect(service.deleteTeam('team-1', 'user-1')).rejects.toMatchObject({
        context: { teamId: 'team-1', rule: TeamDeleteErrorCode.LastTeam },
      });
      expect(mockRepositories.teamsRepository.softDeleteById).not.toHaveBeenCalled();
    });
  });

  describe('getTeamByName', () => {
    it('fetches team by name, counting its members', async () => {
      vi.mocked(mockRepositories.teamsRepository.getByName).mockResolvedValue(team);
      vi.mocked(mockRepositories.usersRepository.count).mockResolvedValue(3);

      expect(await service.getTeamByName(team.name)).toEqual({ ...team, memberCount: 3 });
      expect(mockRepositories.teamsRepository.getByName).toHaveBeenCalledExactlyOnceWith(team.name);
      expect(mockRepositories.usersRepository.count).toHaveBeenCalledExactlyOnceWith({
        filters: { teamIds: [team.id] },
      });
    });
  });

  describe('provider sync', () => {
    const repos = mockRepositories.teamsRepository;
    const payments = {
      ...team,
      id: 'team-payments',
      name: 'payments',
      externalId: 'grp-payments',
      scimGroupId: 'scim-payments',
    };
    const wantedPayments = { groupId: 'scim-payments', externalId: 'grp-payments', name: 'Payments' };
    const actorId = 'system:scim:entra';
    const sync = (teams: (typeof wantedPayments)[], synced = new Map()) =>
      service.syncMemberships({ userId: 'user-1', teams, actorId, synced });

    beforeEach(() => {
      mockRepositories.organizationsRepository.getBySlug.mockResolvedValue({ id: 'org-1', name: 'Default' });
      mockRepositories.usersRepository.list.mockResolvedValue([
        { id: 'user-1', email: 'ada@example.com', name: 'Ada', createdAt: new Date(), updatedAt: new Date() },
      ]);
      repos.listProvisionedTeams.mockResolvedValue([]);
      repos.findByScimGroupId.mockResolvedValue(null);
      repos.findByExternalId.mockResolvedValue(null);
      repos.createExternal.mockResolvedValue(payments);
      repos.addMember.mockResolvedValue({
        id: 'tm-1',
        teamId: payments.id,
        userId: 'user-1',
        membershipKey: 'key',
        createdAt: new Date(),
        provisioned: true,
      });
      repos.removeProvisionedMember.mockResolvedValue({ left: true });
    });

    it('creates a missing team with a normalized name, and adds the user to it', async () => {
      expect(await sync([wantedPayments])).toEqual([]);

      expect(mockRepositories.organizationsRepository.getBySlug).toHaveBeenCalledExactlyOnceWith('default');
      expect(repos.createExternal).toHaveBeenCalledExactlyOnceWith({
        organizationId: 'org-1',
        name: 'payments',
        externalId: 'grp-payments',
        scimGroupId: 'scim-payments',
      });
      expect(repos.listProvisionedTeams).toHaveBeenCalledExactlyOnceWith('user-1');
      expect(repos.addMember).toHaveBeenCalledExactlyOnceWith('team-payments', 'user-1', true);
      expect(mockRepositories.logsRepository.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ action: 'create', actorId, newData: { name: 'payments' } }),
      );
      expect(mockRepositories.logsRepository.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          action: 'edit',
          subjectId: 'team-payments',
          oldData: { member: null },
          newData: { member: 'ada@example.com' },
        }),
      );
    });

    it("finds the Group's team by its SCIM id, without reading the organization", async () => {
      repos.findByScimGroupId.mockResolvedValue(payments);

      expect(await sync([wantedPayments])).toEqual([]);

      expect(repos.findByScimGroupId).toHaveBeenCalledExactlyOnceWith('scim-payments');
      expect(mockRepositories.organizationsRepository.getBySlug).not.toHaveBeenCalled();
      expect(repos.createExternal).not.toHaveBeenCalled();
      expect(repos.addMember).toHaveBeenCalledExactlyOnceWith('team-payments', 'user-1', true);
    });

    it('looks a Group up once per request', async () => {
      const synced = new Map();
      repos.findByScimGroupId.mockResolvedValue(payments);

      await sync([wantedPayments], synced);
      await sync([wantedPayments], synced);

      expect(repos.findByScimGroupId).toHaveBeenCalledOnce();
    });

    it.each([
      ['changed', 'grp-other'],
      ['removed, so it falls back to the SCIM id', 'scim-payments'],
    ])('refuses a Group whose externalId %s, before changing any membership', async (_, externalId) => {
      repos.findByScimGroupId.mockResolvedValue(payments);

      await expect(sync([{ ...wantedPayments, externalId }])).rejects.toBeInstanceOf(UnprocessableError);
      expect(repos.listProvisionedTeams).not.toHaveBeenCalled();
      expect(repos.addMember).not.toHaveBeenCalled();
    });

    it('uses the team another request created first, without auditing a create', async () => {
      repos.createExternal.mockResolvedValue(null);
      repos.findByScimGroupId.mockResolvedValueOnce(null).mockResolvedValueOnce(payments);

      expect(await sync([wantedPayments])).toEqual([]);

      expect(repos.createExternal).toHaveBeenCalledOnce();
      expect(repos.addMember).toHaveBeenCalledExactlyOnceWith('team-payments', 'user-1', true);
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ newData: { member: 'ada@example.com' } }),
      );
    });

    it.each([
      ['name_taken', null],
      ['external_id_taken', { ...payments, scimGroupId: 'scim-deleted' }],
    ])('skips a team it cannot create, as %s', async (reason, holder) => {
      repos.createExternal.mockResolvedValue(null);
      repos.findByExternalId.mockResolvedValue(holder);

      expect(await sync([wantedPayments])).toEqual([{ ...wantedPayments, reason }]);
      expect(repos.addMember).not.toHaveBeenCalled();
    });

    it('skips a team whose name has no letters or digits', async () => {
      expect(await sync([{ ...wantedPayments, name: '!!!' }])).toEqual([
        { ...wantedPayments, name: '!!!', reason: 'name_invalid' },
      ]);
      expect(repos.createExternal).not.toHaveBeenCalled();
      expect(repos.addMember).not.toHaveBeenCalled();
    });

    it('changes nothing when SCIM already made exactly these memberships', async () => {
      repos.findByScimGroupId.mockResolvedValue(payments);
      repos.listProvisionedTeams.mockResolvedValue([payments]);

      expect(await sync([wantedPayments])).toEqual([]);

      expect(repos.addMember).not.toHaveBeenCalled();
      expect(repos.removeProvisionedMember).not.toHaveBeenCalled();
      expect(mockRepositories.usersRepository.list).not.toHaveBeenCalled();
      expect(mockRepositories.logsRepository.create).not.toHaveBeenCalled();
    });

    it('removes the SCIM memberships of teams it no longer lists, and audits the user leaving', async () => {
      repos.listProvisionedTeams.mockResolvedValue([payments]);

      await sync([]);

      expect(repos.removeProvisionedMember).toHaveBeenCalledExactlyOnceWith('team-payments', 'user-1');
      expect(repos.findById).not.toHaveBeenCalled();
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          action: 'edit',
          subjectKey: 'payments',
          oldData: { member: 'ada@example.com' },
          newData: { member: null },
        }),
      );
    });

    it('audits nothing when a local membership already makes the user a member', async () => {
      repos.findByScimGroupId.mockResolvedValue(payments);
      repos.addMember.mockResolvedValue(null);
      await sync([wantedPayments]);

      repos.listProvisionedTeams.mockResolvedValue([payments]);
      repos.removeProvisionedMember.mockResolvedValue({ left: false });
      await sync([]);

      expect(repos.addMember).toHaveBeenCalledOnce();
      expect(repos.removeProvisionedMember).toHaveBeenCalledOnce();
      expect(mockRepositories.logsRepository.create).not.toHaveBeenCalled();
    });

    it('keeps the name a team was created with', async () => {
      repos.findByScimGroupId.mockResolvedValue(payments);

      expect(await sync([{ ...wantedPayments, name: '!!!' }])).toEqual([]);
      expect(repos.addMember).toHaveBeenCalledExactlyOnceWith('team-payments', 'user-1', true);
    });

    it('fails to create a team before the default organization exists', async () => {
      mockRepositories.organizationsRepository.getBySlug.mockResolvedValue(null);

      await expect(sync([wantedPayments])).rejects.toBeInstanceOf(InternalError);
      expect(repos.createExternal).not.toHaveBeenCalled();
    });
  });

  describe('addMembers', () => {
    it('adds each user to the team', async () => {
      await service.addMembers('team-1', ['user-1', 'user-2'], 'actor-1');

      expect(mockRepositories.teamsRepository.addMember).toHaveBeenCalledTimes(2);
      expect(mockRepositories.teamsRepository.addMember).toHaveBeenCalledWith('team-1', 'user-1');
      expect(mockRepositories.teamsRepository.addMember).toHaveBeenCalledWith('team-1', 'user-2');
    });
  });

  describe('removeMember', () => {
    it('removes the user from the team', async () => {
      const membership = {
        id: 'tm-1',
        teamId: 'team-1',
        userId: 'user-1',
        membershipKey: null,
        createdAt: new Date(),
        provisioned: false,
      };
      vi.mocked(mockRepositories.teamsRepository.removeMember).mockResolvedValue(membership);

      const result = await service.removeMember('team-1', 'user-1', 'actor-1');

      expect(result).toEqual(membership);
      expect(mockRepositories.teamsRepository.removeMember).toHaveBeenCalledExactlyOnceWith('team-1', 'user-1');
    });

    it('throws NotFoundError when the user is not a member', async () => {
      vi.mocked(mockRepositories.teamsRepository.removeMember).mockResolvedValue(null);

      await expect(service.removeMember('team-1', 'user-1', 'actor-1')).rejects.toThrow(NotFoundError);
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

    describe('deleteTeam', () => {
      it('authorizes on the target team before writing', async () => {
        await expect(service.deleteTeam('team-1', 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'team', 'team-1');
        expect(mockRepositories.teamsRepository.softDeleteById).not.toHaveBeenCalled();
        expect(mockRepositories.teamsRepository.hardDeleteById).not.toHaveBeenCalled();
      });
    });

    describe('addMembers', () => {
      it('authorizes the caller on the target team before writing', async () => {
        await expect(service.addMembers('team-1', ['user-2'], 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'team', 'team-1');
        expect(mockRepositories.teamsRepository.addMember).not.toHaveBeenCalled();
      });

      it('denies a caller adding themselves to a team they are not in', async () => {
        await expect(service.addMembers('team-1', ['user-1'], 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockRepositories.teamsRepository.addMember).not.toHaveBeenCalled();
      });
    });

    describe('removeMember', () => {
      it('authorizes the caller on the target team before writing', async () => {
        await expect(service.removeMember('team-1', 'user-2', 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(mockAssertCanWrite).toHaveBeenCalledWith('user-1', 'team', 'team-1');
        expect(mockRepositories.teamsRepository.removeMember).not.toHaveBeenCalled();
      });
    });
  });

  describe('with IDENTITY_TEAMS_MODE=external', () => {
    const { teams } = createServicesWithModes({ teams: 'external' });

    it.each([
      ['deleteTeam', () => teams.deleteTeam(team.id, 'user-1'), mockRepositories.teamsRepository.softDeleteById],
      ['addMembers', () => teams.addMembers(team.id, ['user-2'], 'user-1'), mockRepositories.teamsRepository.addMember],
      [
        'removeMember',
        () => teams.removeMember(team.id, 'user-1', 'user-9'),
        mockRepositories.teamsRepository.removeMember,
      ],
    ])('refuses %s before writing', async (_, call, write) => {
      await expect(call()).rejects.toMatchObject({
        code: ErrorCode.IdentityManaged,
        status: 403,
        detail: IDENTITY_MANAGED_DETAILS.teams,
      });
      expect(write).not.toHaveBeenCalled();
    });

    it('refuses a caller without access as Forbidden first', async () => {
      mockAssertCanWrite.mockRejectedValueOnce(notAMemberError());

      await expect(teams.deleteTeam(team.id, 'user-1')).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
});
