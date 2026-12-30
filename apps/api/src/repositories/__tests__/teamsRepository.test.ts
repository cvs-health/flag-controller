// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { and, eq, inArray, isNull } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import createTeamsRepository from 'repositories/teamsRepository.js';
import mockDb from 'test/mockDb.js';
import { PAGINATION_NO_LIMIT } from '../../constants/pagination.js';
import { teamMembers, teams } from 'db/schema/auth.js';
import { scimGroups } from 'db/schema/scim.js';
import { NotFoundError } from '../../errors/AppError.js';

describe('teamsRepository', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('getAccessScope', () => {
    it('returns the distinct team ids the user belongs to', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      methods.where.mockResolvedValue([{ teamId: 'team-1' }, { teamId: 'team-1' }, { teamId: 'team-2' }]);

      const result = await teamsRepository.getAccessScope('user-1');

      expect(result).toEqual({ teamIds: ['team-1', 'team-2'] });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teamMembers.userId, 'user-1'));
    });

    it('returns an empty scope when the user has no memberships', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      methods.where.mockResolvedValue([]);

      const result = await teamsRepository.getAccessScope('user-1');

      expect(result).toEqual({ teamIds: [] });
    });
  });

  describe('listWithScimGroupByExternalIds', () => {
    it('keeps only live teams whose SCIM Group still exists', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      methods.where.mockResolvedValue([{ id: 'team-1', externalId: '4182' }]);

      const result = await teamsRepository.listWithScimGroupByExternalIds(['4182']);

      expect(result).toEqual([{ id: 'team-1', externalId: '4182' }]);
      expect(methods.innerJoin).toHaveBeenCalledExactlyOnceWith(scimGroups, eq(scimGroups.id, teams.scimGroupId));
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(inArray(teams.externalId, ['4182']), isNull(teams.deletedAt)),
      );
    });
  });

  describe('list', () => {
    it('applies pagination params', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      const params = { pagination: { limit: 10, offset: 10 } };

      await teamsRepository.list(params);

      expect(methods.limit).toHaveBeenCalledWith(params.pagination.limit);
      expect(methods.offset).toHaveBeenCalledWith(params.pagination.offset);
    });

    it('skips limit and offset when PAGINATION_NO_LIMIT', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      await teamsRepository.list({ pagination: { limit: PAGINATION_NO_LIMIT, offset: 0 } });

      expect(methods.limit).not.toHaveBeenCalled();
      expect(methods.offset).not.toHaveBeenCalled();
    });

    it('applies filters', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      const applicationIds = ['team-1', 'team-2'];

      await teamsRepository.list({
        filters: { applicationIds, include: { deleted: true } },
        pagination: { limit: 10, offset: 0 },
      });
      expect(methods.where).toHaveBeenCalledWith(and(inArray(teams.id, applicationIds)));

      await teamsRepository.list({ filters: { applicationIds }, pagination: { limit: 10, offset: 0 } });
      expect(methods.where).toHaveBeenCalledWith(and(isNull(teams.deletedAt), inArray(teams.id, applicationIds)));

      await teamsRepository.list({ filters: { organizationId: 'org-1' }, pagination: { limit: 10, offset: 0 } });
      expect(methods.where).toHaveBeenCalledWith(and(isNull(teams.deletedAt), eq(teams.organizationId, 'org-1')));
    });
  });

  describe('count', () => {
    it('applies filters', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      const applicationIds = ['team-1', 'team-2'];

      await teamsRepository.count({ filters: { organizationId: 'org-1' } });

      expect(methods.where).toHaveBeenCalledWith(and(isNull(teams.deletedAt), eq(teams.organizationId, 'org-1')));

      await teamsRepository.count({ filters: { applicationIds } });

      expect(methods.where).toHaveBeenCalledWith(and(isNull(teams.deletedAt), inArray(teams.id, applicationIds)));

      await teamsRepository.count({ filters: { organizationId: 'org-1', userId: 'user-1' } });

      expect(methods.innerJoin).toHaveBeenCalledWith(teamMembers, eq(teams.id, teamMembers.teamId));
      expect(methods.where).toHaveBeenCalledWith(
        and(isNull(teams.deletedAt), eq(teams.organizationId, 'org-1'), eq(teamMembers.userId, 'user-1')),
      );
    });
  });

  describe('findById', () => {
    it('finds by id', async () => {
      const teamId = 'team-1';
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      await teamsRepository.findById(teamId);

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.id, teamId));
    });
  });

  describe('findByName', () => {
    it('returns the team with the name in the organization', async () => {
      const team = { id: 'id', name: 'team-1', organizationId: 'org-1' };
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      methods.limit.mockResolvedValueOnce([team]);

      const result = await teamsRepository.findByName(team.organizationId, team.name);

      expect(result).toEqual(team);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(eq(teams.organizationId, team.organizationId), eq(teams.name, team.name)),
      );
    });

    it('returns null when no team has the name', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      methods.limit.mockResolvedValueOnce([]);

      await expect(teamsRepository.findByName('org-1', 'team-1')).resolves.toBeNull();
    });
  });

  describe('getByName', () => {
    it('gets by name', async () => {
      const team = { id: 'id', name: 'team-1' };
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      methods.limit.mockResolvedValueOnce([team]);

      await teamsRepository.getByName(team.name);

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.name, team.name));
    });

    it('throws when team is not found', async () => {
      const teamName = 'team-1';
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      methods.limit.mockResolvedValueOnce([]);

      await expect(teamsRepository.getByName(teamName)).rejects.toThrow(NotFoundError);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.name, teamName));
    });
  });

  describe('hardDeleteById', () => {
    it('hard-deletes by id', async () => {
      const teamId = 'team-1';
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);

      await teamsRepository.hardDeleteById(teamId);

      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.id, teamId));
    });
  });

  describe('external teams', () => {
    const external = { id: 'team-1', name: 'payments', externalId: 'grp-1', organizationId: 'org-1' };

    it('finds a team by SCIM Group', async () => {
      const [db, methods] = mockDb();
      methods.limit.mockResolvedValueOnce([external]);

      expect(await createTeamsRepository(db).findByScimGroupId('scim-1')).toEqual(external);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.scimGroupId, 'scim-1'));
    });

    it('finds a team by external id', async () => {
      const [db, methods] = mockDb();
      methods.limit.mockResolvedValueOnce([external]);

      expect(await createTeamsRepository(db).findByExternalId('grp-1')).toEqual(external);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(eq(teams.externalId, 'grp-1'));
    });

    it('creates a team with its external id', async () => {
      const [db, methods] = mockDb();
      methods.returning.mockResolvedValueOnce([external]);

      expect(
        await createTeamsRepository(db).createExternal({
          organizationId: 'org-1',
          name: 'payments',
          externalId: 'grp-1',
          scimGroupId: 'scim-1',
        }),
      ).toEqual(external);
      expect(methods.values).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          organizationId: 'org-1',
          name: 'payments',
          externalId: 'grp-1',
          scimGroupId: 'scim-1',
        }),
      );
      expect(methods.onConflictDoNothing).toHaveBeenCalledExactlyOnceWith();
    });

    it('returns null when another request created the team first', async () => {
      const [db, methods] = mockDb();
      methods.returning.mockResolvedValueOnce([]);

      expect(
        await createTeamsRepository(db).createExternal({
          organizationId: 'org-1',
          name: 'payments',
          externalId: 'grp-1',
          scimGroupId: 'scim-1',
        }),
      ).toBeNull();
    });
  });

  describe('provisioned members', () => {
    it('lists the teams the user is in through SCIM', async () => {
      const [db, methods] = mockDb();
      methods.where.mockResolvedValueOnce([{ id: 'team-1', name: 'payments' }]);

      expect(await createTeamsRepository(db).listProvisionedTeams('user-1')).toEqual([
        { id: 'team-1', name: 'payments' },
      ]);
      expect(methods.innerJoin).toHaveBeenCalledExactlyOnceWith(teams, eq(teams.id, teamMembers.teamId));
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(eq(teamMembers.userId, 'user-1'), eq(teamMembers.provisioned, true)),
      );
    });

    it.each([
      [[{ id: 'tm-1' }], true],
      [[], false],
    ])('removes only a provisioned membership (%o)', async (deleted, left) => {
      const [db, methods] = mockDb();
      methods.returning.mockResolvedValueOnce(deleted);

      expect(await createTeamsRepository(db).removeProvisionedMember('team-1', 'user-1')).toEqual({ left });
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(eq(teamMembers.teamId, 'team-1'), eq(teamMembers.userId, 'user-1'), eq(teamMembers.provisioned, true)),
      );
    });
  });

  describe('addMember', () => {
    const inserted = {
      id: 'tm-1',
      teamId: 'team-1',
      userId: 'user-1',
      // Better Auth's computeTeamMembershipKey for ['team-1', 'user-1'].
      membershipKey: 'q2l3Rfjg7lVPxWsiTmz4MdMdWfSfMMgiwE_nXwdpNRc',
      createdAt: new Date(),
      provisioned: false,
    };

    it.each([false, true])(
      "inserts a membership (provisioned=%s) under Better Auth's (team, user) key",
      async (provisioned) => {
        const [db, methods] = mockDb();
        methods.returning.mockResolvedValueOnce([{ ...inserted, provisioned }]);

        expect(await createTeamsRepository(db).addMember('team-1', 'user-1', provisioned)).toEqual({
          ...inserted,
          provisioned,
        });
        expect(methods.insert).toHaveBeenCalledExactlyOnceWith(teamMembers);
        expect(methods.values).toHaveBeenCalledExactlyOnceWith({
          id: expect.any(String),
          teamId: 'team-1',
          userId: 'user-1',
          membershipKey: inserted.membershipKey,
          provisioned,
          createdAt: expect.any(Date),
        });
        expect(methods.onConflictDoNothing).toHaveBeenCalledExactlyOnceWith();
      },
    );

    it('returns null, and keeps the existing membership, when the user is already a member', async () => {
      const [db, methods] = mockDb();
      methods.returning.mockResolvedValueOnce([]);

      expect(await createTeamsRepository(db).addMember('team-1', 'user-1', true)).toBeNull();
    });
  });

  describe('removeMember', () => {
    it('deletes the membership row for the team and user', async () => {
      const [db, methods] = mockDb();
      const teamsRepository = createTeamsRepository(db);
      methods.returning.mockResolvedValue([]);

      const result = await teamsRepository.removeMember('team-1', 'user-1');

      expect(result).toBeNull();
      expect(methods.delete).toHaveBeenCalledExactlyOnceWith(teamMembers);
      expect(methods.where).toHaveBeenCalledExactlyOnceWith(
        and(eq(teamMembers.teamId, 'team-1'), eq(teamMembers.userId, 'user-1')),
      );
    });
  });
});
