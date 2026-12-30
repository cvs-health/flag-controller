// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { discoverOIDCConfig } from '@better-auth/sso';
import { isPublicRoutableHost } from '@better-auth/core/utils/host';
import { IdentityMode, type IdentityModes, type PublicConfig } from 'shared-types';

import { provisionedEntities } from './identityModes.js';

const DEFAULT_AUTH_PROVIDER = 'github';
const SSO_PROVIDER_ID = 'sso';
const DEFAULT_SSO_SCOPES = ['openid', 'profile', 'email'];
// Entra ID sends oid; other IdPs only send sub.
const DEFAULT_EXTERNAL_ID_CLAIMS = ['oid', 'sub'];
const DEFAULT_SCIM_CONNECTION_ID = 'scim';
const MIN_TOKEN_LENGTH = 32;

const AUTH_PROVIDERS = {
  github: readGithubConfig,
  sso: readSsoConfig,
};

let runtimeAuthConfig: Awaited<ReturnType<typeof readAuthConfig>> | undefined;

function fail(message: string): never {
  throw new Error(`Invalid auth configuration: ${message}`);
}

function readEnv(name: string) {
  return process.env[name]?.trim() || undefined;
}

function readList(name: string) {
  return readEnv(name)
    ?.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function readBoolean(name: string, fallback: boolean) {
  const value = readEnv(name) ?? String(fallback);

  if (value !== 'true' && value !== 'false') {
    fail(`${name} must be true or false, got "${value}"`);
  }

  return value === 'true';
}

type IdentityModeEnvName = `IDENTITY_${Uppercase<keyof IdentityModes>}_MODE`;

const IDENTITY_MODE_ENV = {
  users: 'IDENTITY_USERS_MODE',
  teams: 'IDENTITY_TEAMS_MODE',
  applications: 'IDENTITY_APPLICATIONS_MODE',
} as const satisfies Record<keyof IdentityModes, IdentityModeEnvName>;

function readIdentityMode(entity: keyof IdentityModes) {
  const name = IDENTITY_MODE_ENV[entity];
  const value = readEnv(name) ?? IdentityMode.Local;

  if (value !== IdentityMode.Local && value !== IdentityMode.External) {
    fail(`${name} must be local or external, got "${value}"`);
  }

  return value;
}

// Google serves endpoints from several googleapis.com hosts; a private IdP must stay on the issuer origin.
function createDiscoveryOriginCheck(issuerOrigin: string) {
  return (url: string) => {
    const parsed = new URL(url);

    return parsed.origin === issuerOrigin || (parsed.protocol === 'https:' && isPublicRoutableHost(parsed.hostname));
  };
}

function joinNames(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}

function requireEnv(provider: string, names: string[]) {
  const values = names.map(readEnv);
  const missing = names.filter((_, index) => !values[index]);

  if (missing.length) {
    fail(`AUTH_PROVIDER=${provider} requires ${joinNames(missing)}`);
  }

  return values as string[];
}

function readGithubConfig() {
  const [clientId, clientSecret] = requireEnv('github', ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET']);

  return {
    provider: { id: 'github', label: 'GitHub', kind: 'social' as const },
    socialProviders: { github: { clientId, clientSecret } },
  };
}

async function readSsoConfig() {
  const [issuer, clientId, clientSecret] = requireEnv('sso', ['SSO_ISSUER', 'SSO_CLIENT_ID', 'SSO_CLIENT_SECRET']);
  const issuerOrigin = URL.parse(issuer)?.origin ?? fail(`SSO_ISSUER must be a URL, got "${issuer}"`);
  const scopes = readList('SSO_SCOPES') ?? DEFAULT_SSO_SCOPES;
  const externalIdClaim = readEnv('SSO_CLAIM_EXTERNAL_ID');
  const allowedClaim = readEnv('SSO_ALLOWED_CLAIM');
  const allowedClaimValues = readList('SSO_ALLOWED_CLAIM_VALUES');

  // Without openid the IdP issues no ID token, and users are matched by its subject.
  if (!scopes.includes('openid')) {
    fail('SSO_SCOPES must include openid');
  }
  if (!allowedClaim !== !allowedClaimValues) {
    fail('SSO_ALLOWED_CLAIM and SSO_ALLOWED_CLAIM_VALUES must be set together');
  }

  const discovery = await discoverOIDCConfig({
    issuer,
    isTrustedOrigin: createDiscoveryOriginCheck(issuerOrigin),
  }).catch((error) => fail(`OpenID Connect discovery for ${issuer} failed: ${error.message}`));

  return {
    provider: { id: SSO_PROVIDER_ID, label: readEnv('SSO_LABEL'), kind: 'oidc' as const },
    sso: {
      providerId: SSO_PROVIDER_ID,
      issuerOrigin,
      // A configured claim gets no fallback, so a missing claim can't quietly create a second user.
      externalIdClaims: externalIdClaim ? [externalIdClaim] : DEFAULT_EXTERNAL_ID_CLAIMS,
      allowedEmailDomains: readList('SSO_ALLOWED_EMAIL_DOMAINS')?.map((domain) => domain.toLowerCase()),
      allowedClaim: allowedClaim && allowedClaimValues ? { name: allowedClaim, values: allowedClaimValues } : undefined,
      oidcConfig: { ...discovery, issuer, clientId, clientSecret, pkce: true, scopes, overrideUserInfo: true },
    },
  };
}

export type SsoConfig = Awaited<ReturnType<typeof readSsoConfig>>['sso'];

function isAuthProviderId(id: string): id is keyof typeof AUTH_PROVIDERS {
  return Object.hasOwn(AUTH_PROVIDERS, id);
}

function readIdentityConfig(provisioned: ReadonlySet<keyof IdentityModes>) {
  const modes: IdentityModes = {
    users: readIdentityMode('users'),
    teams: readIdentityMode('teams'),
    applications: readIdentityMode('applications'),
  };
  const defaultTeam = readBoolean('IDENTITY_DEFAULT_TEAM', modes.teams === IdentityMode.Local);

  if (defaultTeam && modes.teams === IdentityMode.External) {
    fail('IDENTITY_DEFAULT_TEAM=true needs IDENTITY_TEAMS_MODE=local');
  }
  for (const entity of Object.keys(modes) as (keyof IdentityModes)[]) {
    if (modes[entity] === IdentityMode.External && !provisioned.has(entity)) {
      fail(`${IDENTITY_MODE_ENV[entity]}=external needs a provisioning source, and nothing provisions ${entity}`);
    }
  }
  if (modes.applications === IdentityMode.External && modes.teams === IdentityMode.Local) {
    console.warn(
      'IDENTITY_APPLICATIONS_MODE is external but IDENTITY_TEAMS_MODE is local. Sync gives applications only to teams that still have a SCIM Group, so a row naming any other team is skipped as team_missing.',
    );
  }

  return { modes, defaultTeam };
}

function readToken(name: string) {
  const token = readEnv(name);

  if (token && token.length < MIN_TOKEN_LENGTH) {
    fail(
      `${name} must be at least ${MIN_TOKEN_LENGTH} characters, got ${token.length}. Generate one with: openssl rand -base64 48`,
    );
  }

  return token;
}

/** SCIM is on only when SCIM_BEARER_TOKEN is set. */
function readScimConfig() {
  const token = readToken('SCIM_BEARER_TOKEN');
  const connectionId = readEnv('SCIM_CONNECTION_ID') ?? DEFAULT_SCIM_CONNECTION_ID;

  if (!token) {
    return undefined;
  }
  if (!/^[a-z0-9-]+$/.test(connectionId)) {
    fail(`SCIM_CONNECTION_ID may only contain lowercase letters, numbers and hyphens, got "${connectionId}"`);
  }

  return { token, connectionId };
}

export type ScimConfig = NonNullable<ReturnType<typeof readScimConfig>>;

async function readAuthConfig() {
  const id = readEnv('AUTH_PROVIDER') ?? DEFAULT_AUTH_PROVIDER;

  if (!isAuthProviderId(id)) {
    fail(`AUTH_PROVIDER must be one of ${Object.keys(AUTH_PROVIDERS).join(', ')}, got "${id}"`);
  }

  const scim = readScimConfig();
  // SSO sign-in finds a directory user by the subject SCIM stores, and no other provider sends one.
  if (scim && id !== SSO_PROVIDER_ID) {
    fail('SCIM_BEARER_TOKEN requires AUTH_PROVIDER=sso');
  }
  // PUT /sync/applications is on only when this is set. It attaches applications to teams by their external_id,
  // which only SCIM Groups set, so in practice it also needs SCIM and IDENTITY_TEAMS_MODE=external.
  const syncToken = readToken('SYNC_BEARER_TOKEN');

  return {
    ...(await AUTH_PROVIDERS[id]()),
    identity: readIdentityConfig(provisionedEntities({ scim: Boolean(scim), sync: Boolean(syncToken) })),
    scim,
    syncToken,
  };
}

export async function initializeAuthConfig() {
  runtimeAuthConfig = await readAuthConfig();
  return runtimeAuthConfig;
}

export function getAuthConfig() {
  if (!runtimeAuthConfig) {
    throw new Error('Auth configuration read before initializeAuthConfig() ran');
  }

  return runtimeAuthConfig;
}

export function getPublicConfig(): PublicConfig {
  const { provider, identity } = getAuthConfig();

  return { authProviders: [provider], features: {}, modes: identity.modes };
}
