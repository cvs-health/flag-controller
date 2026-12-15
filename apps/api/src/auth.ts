// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ActionType, SignInErrorCode, SubjectType, TeamCreateErrorCode, USER_DEACTIVATED_DETAIL } from 'shared-types';
import { APIError } from 'better-auth/api';
import { scim } from '@better-auth/scim';
import { sso } from '@better-auth/sso';
import { isPublicRoutableHost } from '@better-auth/core/utils/host';
import { getCurrentAdapter } from '@better-auth/core/context';
import { betterAuth } from 'better-auth/minimal';
import { defaultAc, adminAc, ownerAc } from 'better-auth/plugins/organization/access';
import { drizzle } from 'drizzle-orm/node-postgres';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization, type OrganizationOptions } from 'better-auth/plugins';
import { organizationPluginOptions } from 'shared-constants';

import * as schema from './db/schema/auth.js';
import * as scimSchema from './db/schema/scim.js';
import createRepositories from 'utils/createRepositories.js';
import createServices from 'utils/createServices.js';
import createTeamsService from 'services/teamsService.js';
import getCorsOrigins from './utils/getCorsOrigins.js';
import normalizeTeamName from 'utils/normalizeTeamName.js';
import { DEFAULT_ORGANIZATION } from './constants/organizations.js';
import { SYSTEM } from './constants/common.js';
import { assertCanSignUp } from 'utils/identityModes.js';
import { currentDb, trackTransactions } from 'utils/authTransaction.js';
import { createScimIdentity, scimActorId } from 'utils/scimUser.js';
import { createProvisionSsoUser, createResolveSsoUser } from 'utils/ssoUser.js';
import { createWithTransaction } from 'utils/withTransaction.js';
import { getAuthConfig, type ScimConfig, type SsoConfig } from './utils/getAuthConfig.js';
import { pool } from './plugins/drizzle.js';

type HookParameters<T extends keyof NonNullable<OrganizationOptions['organizationHooks']>> = Parameters<
  NonNullable<NonNullable<OrganizationOptions['organizationHooks']>[T]>
>[0];

// Initialized by main() before this module loads.
const authConfig = getAuthConfig();
const ssoConfig = 'sso' in authConfig ? authConfig.sso : undefined;

const db = drizzle(pool);
const withTransaction = createWithTransaction(db);

/** Services that join the Better Auth transaction the caller runs in, so they see its uncommitted rows. */
const currentServices = () => createServices(createRepositories(currentDb(db)), withTransaction);

function createSsoPlugin(config: SsoConfig) {
  return sso({
    defaultSSO: [
      {
        providerId: config.providerId,
        domain: new URL(config.issuerOrigin).hostname,
        oidcConfig: config.oidcConfig,
      },
    ],
    // The provider comes from the environment only; registering one through the API is disabled.
    providersLimit: 0,
    resolveUser: createResolveSsoUser(config, (externalId) =>
      currentServices().usersService.findByExternalId(externalId),
    ),
    provisionUser: createProvisionSsoUser(config, (userId, externalId) =>
      currentServices().usersService.setExternalId(userId, externalId),
    ),
    provisionUserOnEveryLogin: true,
  });
}

function createScimPlugin({ connectionId, token }: ScimConfig) {
  return scim({
    connections: [{ id: connectionId, credentials: [{ type: 'bearer', id: `${connectionId}-token`, token }] }],
    identity: createScimIdentity(connectionId, () => currentServices().usersService),
  });
}

/**
 * Team membership is what grants write access (see `authorizationService.assertCanWrite`), so
 * `member` gets no `member`/`team` mutation statements. better-auth's own membership endpoints
 * therefore deny by role; team membership is managed through `/teams/:teamId/members`, which is
 * authorized per-team by the service.
 */
export const organizationRoles = {
  admin: adminAc,
  member: defaultAc.newRole({ team: ['create'] }),
  owner: ownerAc,
};

// Exported for direct unit testing since better-auth does not expose plugin hook options on `auth.options`.
export async function beforeCreateTeam({ team }: HookParameters<'beforeCreateTeam'>) {
  const name = normalizeTeamName(team.name);
  const repositories = createRepositories(db);
  const existingTeam = await repositories.teamsRepository.findByName(team.organizationId, name);

  if (existingTeam) {
    throw APIError.from('CONFLICT', { code: TeamCreateErrorCode.AlreadyExists, message: 'Team already exists' });
  }

  return {
    data: {
      ...team,
      name,
    },
  };
}

/** The creator becomes the team's first member, which is what makes the team theirs to administer. */
export async function afterCreateTeam({ team, user }: HookParameters<'afterCreateTeam'>) {
  const repositories = createRepositories(db);

  await repositories.logsRepository.create({
    action: ActionType.Create,
    actorId: user?.id || SYSTEM,
    applicationId: null,
    newData: {
      name: team.name,
    },
    oldData: null,
    subjectId: team.id,
    subjectKey: team.name,
    subjectType: SubjectType.Team,
  });

  if (!user) {
    return;
  }

  // Bypasses teamsService.addMembers deliberately: the team has no members yet, so there is no one
  // assertCanWrite could authorize against; the creator is the actor.
  // Not in the same transaction as the team insert, so a failure here leaves a team with no members
  // rather than rolling it back.
  await repositories.teamsRepository.addMember(team.id, user.id);
}

async function addUserToDefaultTeam(
  userId: string,
  organizationId: string,
  repositories: ReturnType<typeof createRepositories>,
) {
  // Missing when the organization was created with IDENTITY_DEFAULT_TEAM=false.
  const defaultTeam = await repositories.teamsRepository.findByName(organizationId, DEFAULT_ORGANIZATION.slug);
  if (!defaultTeam) {
    return;
  }
  const { teamsService: _teamsService, ...services } = createServices(repositories, withTransaction);
  const teamService = createTeamsService({
    repositories,
    withTransaction,
    // No caller to authorize against here; see hooks below. Don't reuse this instance elsewhere.
    services: { ...services, authorizationService: { assertCanWrite: () => Promise.resolve() } },
    identityModes: authConfig.identity.modes,
  });
  await teamService.addMembers(defaultTeam.id, [userId], userId);
}

export const auth = betterAuth({
  // The SSO plugin's resolveUser requires native transactions; after-hooks still run post-commit.
  database: drizzleAdapter(trackTransactions(db), {
    provider: 'pg',
    usePlural: true,
    schema: { ...schema, ...scimSchema },
    transaction: true,
  }),
  user: {
    additionalFields: {
      externalId: { type: 'string', required: false, input: false },
      deactivatedAt: { type: 'date', required: false, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          if (await currentServices().usersService.isDeactivated(session.userId)) {
            throw new APIError('FORBIDDEN', {
              code: SignInErrorCode.UserDeactivated,
              message: USER_DEACTIVATED_DETAIL,
            });
          }
          const repositories = createRepositories(db);
          const organizationService = createServices(repositories, withTransaction).organizationsService;
          const organization = await organizationService.getBySlug(DEFAULT_ORGANIZATION.slug);

          return {
            data: {
              ...session,
              activeOrganizationId: organization ? organization.id : null,
            },
          };
        },
        // The SSO callback creates a user and their session in one transaction, so the first
        // user's session is created before user.create.after has made the default organization.
        after: async (session, ctx) => {
          if (session.activeOrganizationId || !ctx) {
            return;
          }
          const organization = await currentServices().organizationsService.getBySlug(DEFAULT_ORGANIZATION.slug);
          if (organization) {
            await ctx.context.internalAdapter.updateSession(session.token, { activeOrganizationId: organization.id });
          }
        },
      },
    },
    user: {
      create: {
        before: async (user, ctx) => {
          const repositories = createRepositories(db);

          if (!ctx?.path?.startsWith('/scim/')) {
            // Count inside Better Auth's transaction: SSO sign-in holds a pool connection while this runs.
            const adapter = ctx && (await getCurrentAdapter(ctx.context.adapter));
            const userCount = adapter ? await adapter.count({ model: 'user' }) : await repositories.usersRepository.count();
            return assertCanSignUp(authConfig.identity.modes, userCount);
          }
          // The after hook makes the first user the organization's owner, and that must be someone who signs in.
          const organizationService = createServices(repositories, withTransaction).organizationsService;
          if (!(await organizationService.getBySlug(DEFAULT_ORGANIZATION.slug))) {
            throw new APIError('CONFLICT', {
              schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
              status: '409',
              detail:
                'Sign in to Flag Controller once before provisioning users, so that account owns the organization.',
            });
          }
          // SSO sign-in finds the user by this subject, the same one their SCIM resource carries.
          const externalId: unknown = ctx.body?.externalId;
          return typeof externalId === 'string' ? { data: { ...user, externalId } } : undefined;
        },
        after: async (user, ctx) => {
          const repositories = createRepositories(db);
          const { organizationsService: organizationService, usersService } = createServices(
            repositories,
            withTransaction,
          );
          if (authConfig.scim && ctx?.path?.startsWith('/scim/')) {
            await usersService.logProvisioned(user, scimActorId(authConfig.scim.connectionId));
          }
          const organization = await organizationService.getBySlug(DEFAULT_ORGANIZATION.slug);

          if (organization) {
            await auth.api.addMember({
              body: {
                organizationId: organization.id,
                role: 'member',
                userId: user.id,
              },
            });
            if (authConfig.identity.defaultTeam) {
              await addUserToDefaultTeam(user.id, organization.id, repositories);
            }
          } else {
            // Creates the default organization and team of the same name
            await auth.api.createOrganization({
              body: {
                name: DEFAULT_ORGANIZATION.name,
                slug: DEFAULT_ORGANIZATION.slug,
                userId: user.id,
              },
            });
          }
        },
      },
    },
  },
  plugins: [
    organization({
      ...organizationPluginOptions,
      // Better Auth puts the organization's creator in the default team, so the setting must reach it too.
      teams: {
        ...organizationPluginOptions.teams,
        defaultTeam: { enabled: authConfig.identity.defaultTeam },
      },
      roles: organizationRoles,
      membershipLimit: 1000000,
      organizationHooks: {
        beforeCreateTeam,
        afterCreateTeam,
      },
    }),
    ...(ssoConfig ? [createSsoPlugin(ssoConfig)] : []),
    ...(authConfig.scim ? [createScimPlugin(authConfig.scim)] : []),
  ],
  // Only a private-network IdP (local Keycloak, VPN) is trusted: trusted origins skip better-auth's SSRF checks.
  trustedOrigins: [
    ...getCorsOrigins(),
    ...(ssoConfig && !isPublicRoutableHost(new URL(ssoConfig.issuerOrigin).hostname) ? [ssoConfig.issuerOrigin] : []),
  ],
  ...(process.env.AUTH_COOKIE_DOMAIN
    ? {
        advanced: {
          crossSubDomainCookies: {
            enabled: true,
            domain: process.env.AUTH_COOKIE_DOMAIN,
          },
        },
      }
    : {}),
  socialProviders: 'socialProviders' in authConfig ? authConfig.socialProviders : {},
});
