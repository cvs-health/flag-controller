// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionType, SubjectType, TeamCreateErrorCode } from 'shared-types';

import { SYSTEM } from '../constants/common.js';
import { afterCreateTeam, auth, beforeCreateTeam, organizationRoles } from '../auth.js';
import { mockRepositories } from 'test/testUtils.js';
import { user } from 'test/setup.js';

const mocks = vi.hoisted(() => ({
  betterAuth: vi.fn(),
  drizzle: vi.fn(),
  getBySlug: vi.fn(),
  addMembers: vi.fn(),
}));

vi.mock('../utils/createRepositories.js', () => ({
  default: vi.fn(() => ({
    teamsRepository: mockRepositories.teamsRepository,
    logsRepository: mockRepositories.logsRepository,
    usersRepository: mockRepositories.usersRepository,
  })),
}));

// No provisioning source exists yet, so stand one in for the external-mode hooks.
vi.mock('../utils/identityModes.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/identityModes.js')>()),
  PROVISIONED_ENTITIES: new Set(['users', 'teams', 'applications']),
}));

vi.mock('../services/organizationsService.js', () => ({
  default: vi.fn(() => ({
    getBySlug: mocks.getBySlug,
  })),
}));

vi.mock('../services/teamsService.js', () => ({
  default: vi.fn(() => ({
    addMembers: mocks.addMembers,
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
    it('adds the user to the default organization when it exists', async () => {
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });
      mockRepositories.teamsRepository.findByName.mockResolvedValueOnce(defaultTeam);

      await hooks.user.create.after(user, null);

      expect(auth.api.addMember).toHaveBeenCalledExactlyOnceWith({
        body: {
          organizationId: 'org-1',
          role: 'member',
          userId: user.id,
        },
      });
      expect(auth.api.createOrganization).not.toHaveBeenCalled();
    });

    it('adds the user to the default team when the organization and team exist', async () => {
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });
      mockRepositories.teamsRepository.findByName.mockResolvedValueOnce(defaultTeam);

      await hooks.user.create.after(user, null);

      expect(mockRepositories.teamsRepository.findByName).toHaveBeenCalledExactlyOnceWith('org-1', 'default');
      expect(mocks.addMembers).toHaveBeenCalledExactlyOnceWith('team-1', [user.id], user.id);
    });

    it('still signs the user in when the organization has no default team', async () => {
      mocks.getBySlug.mockResolvedValue({ id: 'org-1' });
      mockRepositories.teamsRepository.findByName.mockResolvedValueOnce(null);

      await expect(hooks.user.create.after(user)).resolves.toBeUndefined();

      expect(mocks.addMembers).not.toHaveBeenCalled();
    });

    it('creates the default organization when it is missing', async () => {
      mocks.getBySlug.mockResolvedValue(null);

      await hooks.user.create.after(user, null);

      expect(auth.api.createOrganization).toHaveBeenCalledExactlyOnceWith({
        body: {
          name: 'default',
          slug: 'default',
          userId: user.id,
        },
      });
      expect(auth.api.addMember).not.toHaveBeenCalled();
      expect(mockRepositories.teamsRepository.findByName).not.toHaveBeenCalled();
      expect(mocks.addMembers).not.toHaveBeenCalled();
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

  it('counts users through the active transaction during sign-in', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_USERS_MODE: 'external' })).options;
    const { runWithAdapter } = await import('@better-auth/core/context');
    const transaction = { count: vi.fn().mockResolvedValue(1) };
    const ctx = { context: { adapter: { count: vi.fn() } } };

    await expect(
      runWithAdapter(transaction as never, () => databaseHooks.user.create.before(user, ctx as never)),
    ).rejects.toMatchObject({ body: { code: 'IDENTITY_MANAGED' } });
    expect(transaction.count).toHaveBeenCalledWith({ model: 'user' });
    expect(ctx.context.adapter.count).not.toHaveBeenCalled();
    expect(mockRepositories.usersRepository.count).not.toHaveBeenCalled();
  });

  it('lets SCIM create users when users are external', async () => {
    const { databaseHooks } = (await loadAuth({ IDENTITY_USERS_MODE: 'external' })).options;
    mockRepositories.usersRepository.count.mockResolvedValue(1);
    mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

    await expect(
      databaseHooks.user.create.before(user, { path: '/scim/v2/Users', body: { externalId: 'oid-1' } } as never),
    ).resolves.toEqual({ data: { ...user, externalId: 'oid-1' } });
  });

  it('creates a SCIM user without a subject when the directory sends no externalId', async () => {
    const { databaseHooks } = (await loadAuth({})).options;
    mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

    await expect(
      databaseHooks.user.create.before(user, { path: '/scim/v2/Users', body: {} } as never),
    ).resolves.toBeUndefined();
  });

  it('audits a user SCIM provisioned as the connection, and no one who signed in', async () => {
    const { databaseHooks } = (
      await loadAuth({ SCIM_BEARER_TOKEN: 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ', SCIM_CONNECTION_ID: 'entra' })
    ).options;
    mocks.getBySlug.mockResolvedValue({ id: 'org-1' });
    mocks.getTeamByName.mockResolvedValue({ id: 'team-1' });

    await databaseHooks.user.create.after(user, { path: '/sso/callback/sso' } as never);
    expect(mockRepositories.logsRepository.create).not.toHaveBeenCalled();

    await databaseHooks.user.create.after(user, { path: '/scim/v2/Users' } as never);
    expect(mockRepositories.logsRepository.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        action: 'create',
        actorId: 'system:scim:entra',
        subjectType: 'user',
        subjectId: user.id,
      }),
    );
  });

  it('refuses SCIM users until a sign-in has created the organization, so the directory cannot pick its owner', async () => {
    const { databaseHooks } = (await loadAuth({})).options;
    mocks.getBySlug.mockResolvedValue(null);

    await expect(databaseHooks.user.create.before(user, { path: '/scim/v2/Users' } as never)).rejects.toMatchObject({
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
    mocks.getBySlug.mockResolvedValue({ id: 'org-1' });

    await databaseHooks.user.create.after(user, null);

    expect(mocks.addMembers).not.toHaveBeenCalled();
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
