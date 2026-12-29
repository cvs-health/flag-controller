// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionType, SubjectType, TeamCreateErrorCode } from 'shared-types';

import { SYSTEM } from '../constants/common.js';
import { afterCreateTeam, auth, beforeCreateTeam, organizationRoles } from '../auth.js';
import { mockRepositories } from 'test/testUtils.js';
import { user } from 'test/setup.js';
import { stubSsoEnv } from 'test/sso.js';

const mocks = vi.hoisted(() => ({
  betterAuth: vi.fn(),
  drizzle: vi.fn(),
  getBySlug: vi.fn(),
}));

vi.mock('../utils/createRepositories.js', () => ({
  default: vi.fn(() => ({
    teamsRepository: mockRepositories.teamsRepository,
    logsRepository: mockRepositories.logsRepository,
    organizationsRepository: mockRepositories.organizationsRepository,
    usersRepository: mockRepositories.usersRepository,
  })),
}));

// Stand in a provisioning source for every entity, so the hooks can be tested under each external mode.
vi.mock('../utils/identityModes.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/identityModes.js')>()),
  provisionedEntities: () => new Set(['users', 'teams', 'applications']),
}));

vi.mock('../services/organizationsService.js', () => ({
  default: vi.fn(() => ({
    getBySlug: mocks.getBySlug,
  })),
}));

describe('auth database hooks', () => {
  const hooks = auth.options.databaseHooks;
  const session = {
    id: 'session-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    userId: 'user-1',
    activeOrganizationId: null,
    expiresAt: new Date(),
    token: '',
  };
  const organization = {
    createdAt: new Date(),
    id: 'org-1',
    name: 'default',
    slug: 'default',
  };
  const team = {
    id: 'team-1',
    organizationId: 'org-1',
    name: 'my-team',
  };
  const defaultTeam = {
    ...team,
    externalId: null,
    scimGroupId: null,
    name: 'default',
    createdAt: new Date(),
    deletedAt: null,
    memberCount: 1,
    updatedAt: null,
  };
  const user = {
    createdAt: new Date(),
    email: 'user@example.com',
    emailVerified: false,
    id: 'user-1',
    name: 'User',
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('session create before hook', () => {
    it('sets the default organization as the active organization', async () => {
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

      const result = await hooks.session.create.before(session);

      expect(result).toEqual({ data: { ...session, activeOrganizationId: 'org-1' } });
    });

    it('leaves the active organization unset when the default organization is missing', async () => {
      const updatedSession = { ...session, activeOrganizationId: 'existing-org' };
      mocks.getBySlug.mockResolvedValue(null);

      const result = await hooks.session.create.before(updatedSession);

      expect(result).toEqual({ data: { ...updatedSession, activeOrganizationId: null } });
    });

    it('refuses a session for a user the directory deactivated', async () => {
      mockRepositories.usersRepository.isDeactivated.mockResolvedValueOnce(true);

      await expect(hooks.session.create.before(session)).rejects.toMatchObject({
        statusCode: 403,
        body: { code: 'user_deactivated', message: 'Your account has been deactivated.' },
      });
    });
  });

  describe('session create after hook', () => {
    function hookContext() {
      return { context: { internalAdapter: { updateSession: vi.fn() } } };
    }

    it("sets the default organization on the first user's session once it exists", async () => {
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });
      const ctx = hookContext();

      await hooks.session.create.after({ ...session, token: 'token-1' }, ctx as never);

      expect(ctx.context.internalAdapter.updateSession).toHaveBeenCalledExactlyOnceWith('token-1', {
        activeOrganizationId: 'org-1',
      });
    });

    it('leaves a session that already has an active organization alone', async () => {
      const ctx = hookContext();

      await hooks.session.create.after({ ...session, activeOrganizationId: 'org-1' }, ctx as never);

      expect(mocks.getBySlug).not.toHaveBeenCalled();
      expect(ctx.context.internalAdapter.updateSession).not.toHaveBeenCalled();
    });
  });

  describe('user create after hook', () => {
    const { organizationsRepository, teamsRepository } = mockRepositories;

    it('adds the user to the default organization and its default team', async () => {
      organizationsRepository.getBySlug.mockResolvedValue({ id: 'org-1', name: 'default' });
      teamsRepository.findByName.mockResolvedValueOnce(defaultTeam);

      await hooks.user.create.after(user, null);

      expect(organizationsRepository.addMember).toHaveBeenCalledExactlyOnceWith('org-1', user.id);
      expect(teamsRepository.findByName).toHaveBeenCalledExactlyOnceWith('org-1', 'default');
      expect(teamsRepository.addMember).toHaveBeenCalledExactlyOnceWith('team-1', user.id);
      expect(auth.api.createOrganization).not.toHaveBeenCalled();
    });

    it.each([
      ['has no default team', null],
      ['deleted its default team', { ...defaultTeam, deletedAt: new Date() }],
    ])('still signs the user in when the organization %s', async (_, team) => {
      organizationsRepository.getBySlug.mockResolvedValue({ id: 'org-1', name: 'default' });
      teamsRepository.findByName.mockResolvedValueOnce(team);

      await expect(hooks.user.create.after(user, null)).resolves.toBeUndefined();

      expect(organizationsRepository.addMember).toHaveBeenCalledOnce();
      expect(teamsRepository.addMember).not.toHaveBeenCalled();
    });

    it('creates the default organization when it is missing', async () => {
      organizationsRepository.getBySlug.mockResolvedValue(null);

      await hooks.user.create.after(user, null);

      expect(auth.api.createOrganization).toHaveBeenCalledExactlyOnceWith({
        body: {
          name: 'default',
          slug: 'default',
          userId: user.id,
        },
      });
      expect(organizationsRepository.addMember).not.toHaveBeenCalled();
      expect(teamsRepository.findByName).not.toHaveBeenCalled();
    });

    it('leaves a SCIM user to reconcileUser, which adds the memberships inside the SCIM transaction', async () => {
      await hooks.user.create.after(user, { path: '/scim/v2/Users' } as never);

      expect(organizationsRepository.getBySlug).not.toHaveBeenCalled();
      expect(auth.api.createOrganization).not.toHaveBeenCalled();
    });
  });

  describe('beforeCreateTeam organization hook', () => {
    it('normalizes the team name into lowercase, kebab-case', async () => {
      const result = await beforeCreateTeam({
        team: { name: 'My Team', organizationId: organization.id },
        organization,
      });

      expect(result).toEqual({ data: { name: team.name, organizationId: organization.id } });
    });

    it('leaves an already normalized team name unchanged', async () => {
      const result = await beforeCreateTeam({
        team: { name: team.name, organizationId: organization.id },
        organization,
      });

      expect(result).toEqual({ data: { name: team.name, organizationId: organization.id } });
    });

    it('checks for an existing team using the normalized name', async () => {
      await beforeCreateTeam({
        team: { name: 'My Team', organizationId: organization.id },
        organization,
      });

      expect(mockRepositories.teamsRepository.findByName).toHaveBeenCalledExactlyOnceWith(organization.id, team.name);
    });

    it('rejects a team name that is already in use', async () => {
      mockRepositories.teamsRepository.findByName.mockResolvedValueOnce({
        ...team,
        createdAt: new Date(),
        deletedAt: null,
        externalId: null,
        scimGroupId: null,
        memberCount: 0,
        updatedAt: null,
      });

      await expect(
        beforeCreateTeam({ team: { name: team.name, organizationId: organization.id }, organization }),
      ).rejects.toMatchObject({
        status: 'CONFLICT',
        body: { code: TeamCreateErrorCode.AlreadyExists, message: 'Team already exists' },
      });
    });
  });

  describe('afterCreateTeam organization hook', () => {
    it('adds the creator as the first member so the team is theirs to administer', async () => {
      await afterCreateTeam({ team: { ...team, createdAt: new Date() }, user, organization });

      expect(mockRepositories.teamsRepository.addMember).toHaveBeenCalledExactlyOnceWith('team-1', 'user-1');
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith({
        action: ActionType.Create,
        actorId: user.id,
        applicationId: null,
        newData: {
          name: team.name,
        },
        oldData: null,
        subjectId: team.id,
        subjectKey: team.name,
        subjectType: SubjectType.Team,
      });
    });

    it('does nothing when there is no creator to attribute the team to', async () => {
      await afterCreateTeam({ team: { ...team, createdAt: new Date() }, organization });

      expect(mockRepositories.teamsRepository.addMember).not.toHaveBeenCalled();
      expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith({
        action: ActionType.Create,
        actorId: SYSTEM,
        applicationId: null,
        newData: {
          name: team.name,
        },
        oldData: null,
        subjectId: team.id,
        subjectKey: team.name,
        subjectType: SubjectType.Team,
      });
    });
  });
});

describe('auth with identity modes', () => {
  // auth.ts reads the config when it loads, so each test loads a fresh copy after configuring.
  async function loadAuth(env: Record<string, string>) {
    vi.resetModules();
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    // SCIM requires SSO sign-in.
    if (env.SCIM_BEARER_TOKEN) stubSsoEnv(env);
    await (await import('../utils/getAuthConfig.js')).initializeAuthConfig();

    return (await import('../auth.js')).auth;
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('lets the first user sign up when users are external', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_USERS_MODE: 'external' })).options;
    mockRepositories.usersRepository.count.mockResolvedValueOnce(0);

    await expect(databaseHooks.user.create.before(user, null)).resolves.toBeUndefined();
  });

  it('refuses a later sign-up when users are external', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_USERS_MODE: 'external' })).options;
    mockRepositories.usersRepository.count.mockResolvedValueOnce(1);

    await expect(databaseHooks.user.create.before(user, null)).rejects.toMatchObject({
      body: { code: 'IDENTITY_MANAGED' },
    });
  });

  it('lets SCIM create users when users are external', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_USERS_MODE: 'external' })).options;
    mockRepositories.usersRepository.count.mockResolvedValue(1);
    mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

    await expect(
      databaseHooks.user.create.before(user, { path: '/scim/v2/Users', body: { externalId: 'oid-1' } }),
    ).resolves.toEqual({ data: { ...user, externalId: 'oid-1' } });
  });

  it.each([{}, { externalId: '' }])(
    'creates a SCIM user without a subject when the directory sends %o',
    async (body) => {
      const { databaseHooks } = (await loadAuth({})).options;
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

      await expect(databaseHooks.user.create.before(user, { path: '/scim/v2/Users', body })).resolves.toBeUndefined();
    },
  );

  it("raises Better Auth's read limit only for SCIM", async () => {
    expect((await loadAuth({})).options.advanced.database).toBeUndefined();
    expect(
      (await loadAuth({ SCIM_BEARER_TOKEN: 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ' })).options.advanced.database,
    ).toEqual({ defaultFindManyLimit: 100_000 });
  });

  it('maps SCIM Groups to teams only when teams are external', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const token = 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ';
    const projection = async (env: Record<string, string>) =>
      (
        (await loadAuth(env)).options.plugins.find((plugin) => plugin.id === 'scim') as {
          options: { projection?: unknown };
        }
      ).options.projection;

    expect(await projection({ SCIM_BEARER_TOKEN: token })).toBeUndefined();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'SCIM Groups are accepted but ignored, because IDENTITY_TEAMS_MODE is local.',
    );

    expect(await projection({ SCIM_BEARER_TOKEN: token, IDENTITY_TEAMS_MODE: 'external' })).toBeDefined();

    warn.mockRestore();
  });

  it('refuses SCIM users until a sign-in has created the organization, so the directory cannot pick its owner', async () => {
    const { databaseHooks } = (await loadAuth({})).options;
    mocks.getBySlug.mockResolvedValue(null);

    await expect(databaseHooks.user.create.before(user, { path: '/scim/v2/Users' })).rejects.toMatchObject({
      statusCode: 409,
      body: { detail: expect.stringContaining('Sign in to Flag Controller once') },
    });
  });

  it.each([
    [{}, true],
    [{ IDENTITY_DEFAULT_TEAM: 'false' }, false],
    [{ IDENTITY_TEAMS_MODE: 'external' }, false],
  ])('passes the default team setting to the organization plugin with %o', async (env, enabled) => {
    await loadAuth(env);
    const { organization } = await import('better-auth/plugins');

    expect(vi.mocked(organization).mock.calls[0]?.[0]?.teams?.defaultTeam).toEqual({ enabled });
  });

  it('leaves a new user out of the default team when it is off', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_DEFAULT_TEAM: 'false' })).options;
    mockRepositories.organizationsRepository.getBySlug.mockResolvedValue({ id: 'org-1', name: 'default' });

    await databaseHooks.user.create.after(user, null);

    expect(mockRepositories.organizationsRepository.addMember).toHaveBeenCalledOnce();
    expect(mockRepositories.teamsRepository.findByName).not.toHaveBeenCalled();
  });
});

describe('organizationRoles', () => {
  it('denies members every better-auth membership mutation so team membership only changes via /teams', () => {
    const { member } = organizationRoles;

    expect(member.authorize({ team: ['create'] }).success).toBe(true);
    expect(member.authorize({ team: ['update'] }).success).toBe(false);
    expect(member.authorize({ team: ['delete'] }).success).toBe(false);
    expect(member.authorize({ member: ['create'] }).success).toBe(false);
    expect(member.authorize({ member: ['update'] }).success).toBe(false);
    expect(member.authorize({ member: ['delete'] }).success).toBe(false);
  });
});
