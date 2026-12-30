// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { discoverOIDCConfig } from '@better-auth/sso';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientSecret, discovery, issuer, loadSsoConfig, stubSsoEnv } from 'test/sso.js';
import { LOCAL_IDENTITY_MODES } from 'shared-types';
import { getAuthConfig, getPublicConfig, initializeAuthConfig } from '../getAuthConfig.js';

afterEach(async () => {
  vi.unstubAllEnvs();
  await initializeAuthConfig();
});

describe('getAuthConfig', () => {
  it('defaults to GitHub when AUTH_PROVIDER is unset', async () => {
    vi.stubEnv('AUTH_PROVIDER', undefined);

    expect(await initializeAuthConfig()).toEqual({
      provider: { id: 'github', label: 'GitHub', kind: 'social' },
      socialProviders: {
        github: { clientId: 'test-github-client-id', clientSecret: 'test-github-client-secret' },
      },
      identity: { modes: LOCAL_IDENTITY_MODES, defaultTeam: true },
    });
  });

  it('returns the config stored by initializeAuthConfig', async () => {
    const config = await initializeAuthConfig();

    expect(getAuthConfig()).toBe(config);
  });

  it('rejects an unknown AUTH_PROVIDER and lists the supported ones', async () => {
    vi.stubEnv('AUTH_PROVIDER', 'nope');

    await expect(initializeAuthConfig()).rejects.toThrow(
      'Invalid auth configuration: AUTH_PROVIDER must be one of github, sso, got "nope"',
    );
  });

  it.each([
    ['GITHUB_CLIENT_ID', 'requires GITHUB_CLIENT_ID'],
    ['GITHUB_CLIENT_SECRET', 'requires GITHUB_CLIENT_SECRET'],
  ])('names %s when it is missing', async (name, message) => {
    vi.stubEnv(name, '');

    await expect(initializeAuthConfig()).rejects.toThrow(`AUTH_PROVIDER=github ${message}`);
  });

  it('names both credentials when both are missing', async () => {
    vi.stubEnv('GITHUB_CLIENT_ID', '');
    vi.stubEnv('GITHUB_CLIENT_SECRET', '');

    await expect(initializeAuthConfig()).rejects.toThrow('requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET');
  });

  it('throws when read before initialization', async () => {
    vi.resetModules();
    const fresh = await import('../getAuthConfig.js');

    expect(() => fresh.getAuthConfig()).toThrow('Auth configuration read before initializeAuthConfig() ran');
  });
});

describe('getAuthConfig with AUTH_PROVIDER=sso', () => {
  beforeEach(() => {
    stubSsoEnv();
  });

  it('needs only the issuer, client id and secret, and takes endpoints from discovery', async () => {
    expect(await initializeAuthConfig()).toEqual({
      provider: { id: 'sso', label: undefined, kind: 'oidc' },
      sso: {
        providerId: 'sso',
        issuerOrigin: 'https://sso.example.com',
        externalIdClaims: ['oid', 'sub'],
        allowedEmailDomains: undefined,
        allowedClaim: undefined,
        oidcConfig: {
          ...discovery,
          clientId: 'flag-controller',
          clientSecret,
          pkce: true,
          scopes: ['openid', 'profile', 'email'],
          overrideUserInfo: true,
        },
      },
      identity: { modes: LOCAL_IDENTITY_MODES, defaultTeam: true },
    });
  });

  it('trusts the issuer origin and public HTTPS hosts during discovery', async () => {
    const privateIssuer = 'http://localhost:8081/realms/demo';
    stubSsoEnv({ SSO_ISSUER: privateIssuer });
    await initializeAuthConfig();

    const { isTrustedOrigin } = vi.mocked(discoverOIDCConfig).mock.calls[0][0];

    expect(isTrustedOrigin?.(`${privateIssuer}/protocol/openid-connect/certs`)).toBe(true);
    expect(isTrustedOrigin?.('https://oauth2.googleapis.com/token')).toBe(true);
    expect(isTrustedOrigin?.('http://sso.example.com/certs')).toBe(false);
    expect(isTrustedOrigin?.('https://169.254.169.254/latest/meta-data')).toBe(false);
  });

  it('reads the optional settings', async () => {
    const sso = await loadSsoConfig({
      SSO_LABEL: 'App Registry',
      SSO_SCOPES: 'openid, email',
      SSO_CLAIM_EXTERNAL_ID: 'employee_id',
      SSO_ALLOWED_EMAIL_DOMAINS: 'Contoso.com, fabrikam.com',
      SSO_ALLOWED_CLAIM: 'tid',
      SSO_ALLOWED_CLAIM_VALUES: '4b1c6f0e-9d3a-4e7b-8a2c-1f5d9e0b7c34',
    });

    expect(getPublicConfig().authProviders).toEqual([{ id: 'sso', label: 'App Registry', kind: 'oidc' }]);
    expect(sso).toMatchObject({
      externalIdClaims: ['employee_id'],
      allowedEmailDomains: ['contoso.com', 'fabrikam.com'],
      allowedClaim: { name: 'tid', values: ['4b1c6f0e-9d3a-4e7b-8a2c-1f5d9e0b7c34'] },
      oidcConfig: { scopes: ['openid', 'email'] },
    });
  });

  it('names every missing required variable', async () => {
    stubSsoEnv({ SSO_ISSUER: '', SSO_CLIENT_ID: '', SSO_CLIENT_SECRET: '' });

    await expect(initializeAuthConfig()).rejects.toThrow(
      'AUTH_PROVIDER=sso requires SSO_ISSUER, SSO_CLIENT_ID and SSO_CLIENT_SECRET',
    );
  });

  it('fails with the IdP error when discovery fails', async () => {
    vi.mocked(discoverOIDCConfig).mockRejectedValue(new Error('Discovery endpoint not found'));

    await expect(initializeAuthConfig()).rejects.toThrow(
      `OpenID Connect discovery for ${issuer} failed: Discovery endpoint not found`,
    );
  });

  it.each([
    [{ SSO_ISSUER: 'sso.example.com/realms/corp' }, 'SSO_ISSUER must be a URL, got "sso.example.com/realms/corp"'],
    [{ SSO_SCOPES: 'profile,email' }, 'SSO_SCOPES must include openid'],
    [{ SSO_ALLOWED_CLAIM: 'tid' }, 'SSO_ALLOWED_CLAIM and SSO_ALLOWED_CLAIM_VALUES must be set together'],
    [
      { SSO_ALLOWED_CLAIM_VALUES: 'contoso.com' },
      'SSO_ALLOWED_CLAIM and SSO_ALLOWED_CLAIM_VALUES must be set together',
    ],
  ])('rejects %o', async (env, message) => {
    stubSsoEnv(env);

    await expect(initializeAuthConfig()).rejects.toThrow(message);
  });
});

describe('getPublicConfig', () => {
  it('reports the GitHub provider without its credentials', () => {
    const publicConfig = getPublicConfig();

    expect(publicConfig).toEqual({
      authProviders: [{ id: 'github', label: 'GitHub', kind: 'social' }],
      features: {},
      modes: LOCAL_IDENTITY_MODES,
    });
    expect(JSON.stringify(publicConfig)).not.toContain('test-github-client');
  });

  it('reports the SSO provider without its credentials or issuer', async () => {
    await loadSsoConfig();

    const publicConfig = JSON.stringify(getPublicConfig());

    expect(publicConfig).toBe(
      '{"authProviders":[{"id":"sso","kind":"oidc"}],"features":{},"modes":{"users":"local","teams":"local","applications":"local"}}',
    );
    expect(publicConfig).not.toContain(clientSecret);
    expect(publicConfig).not.toContain('sso.example.com');
  });
});

describe('identity config', () => {
  async function readIdentity() {
    return (await initializeAuthConfig()).identity;
  }

  it('defaults every mode to local when unset', async () => {
    vi.stubEnv('IDENTITY_USERS_MODE', undefined);
    vi.stubEnv('IDENTITY_TEAMS_MODE', undefined);
    vi.stubEnv('IDENTITY_APPLICATIONS_MODE', undefined);

    expect((await readIdentity()).modes).toEqual(LOCAL_IDENTITY_MODES);
  });

  it('accepts explicit local modes', async () => {
    vi.stubEnv('IDENTITY_USERS_MODE', 'local');
    vi.stubEnv('IDENTITY_TEAMS_MODE', 'local');
    vi.stubEnv('IDENTITY_APPLICATIONS_MODE', 'local');

    expect((await readIdentity()).modes).toEqual(LOCAL_IDENTITY_MODES);
  });

  it.each([
    ['IDENTITY_USERS_MODE', 'users'],
    ['IDENTITY_TEAMS_MODE', 'teams'],
    ['IDENTITY_APPLICATIONS_MODE', 'applications'],
  ])('fails startup when %s is external and no source provisions %s', async (name, entity) => {
    vi.stubEnv(name, 'external');

    await expect(initializeAuthConfig()).rejects.toThrow(
      `Invalid auth configuration: ${name}=external needs a provisioning source, and nothing provisions ${entity}`,
    );
  });

  it('does not treat SSO sign-in as a provisioning source', async () => {
    stubSsoEnv();
    vi.stubEnv('IDENTITY_TEAMS_MODE', 'external');

    await expect(initializeAuthConfig()).rejects.toThrow('IDENTITY_TEAMS_MODE=external needs a provisioning source');
  });

  it('lets IDENTITY_DEFAULT_TEAM=false turn the default team off', async () => {
    vi.stubEnv('IDENTITY_DEFAULT_TEAM', 'false');

    expect((await readIdentity()).defaultTeam).toBe(false);
  });

  it.each([
    [{ IDENTITY_TEAMS_MODE: 'blended' }, 'IDENTITY_TEAMS_MODE must be local or external, got "blended"'],
    [{ IDENTITY_DEFAULT_TEAM: 'yes' }, 'IDENTITY_DEFAULT_TEAM must be true or false, got "yes"'],
    [
      { IDENTITY_TEAMS_MODE: 'external', IDENTITY_DEFAULT_TEAM: 'true' },
      'IDENTITY_DEFAULT_TEAM=true needs IDENTITY_TEAMS_MODE=local',
    ],
  ])('fails startup on %o', async (env, message) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);

    await expect(initializeAuthConfig()).rejects.toThrow(message);
  });
});

describe('SCIM config', () => {
  const token = 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ';

  async function readScim() {
    return (await initializeAuthConfig()).scim;
  }

  beforeEach(() => {
    stubSsoEnv();
  });

  it('is off when SCIM_BEARER_TOKEN is unset', async () => {
    expect(await readScim()).toBeUndefined();
  });

  it('fails startup with GitHub sign-in, which cannot find the users SCIM creates', async () => {
    vi.stubEnv('AUTH_PROVIDER', 'github');
    vi.stubEnv('SCIM_BEARER_TOKEN', token);

    await expect(initializeAuthConfig()).rejects.toThrow('SCIM_BEARER_TOKEN requires AUTH_PROVIDER=sso');
  });

  it('names the connection scim by default', async () => {
    vi.stubEnv('SCIM_BEARER_TOKEN', token);

    expect(await readScim()).toEqual({ token, connectionId: 'scim' });
  });

  it('reads SCIM_CONNECTION_ID', async () => {
    vi.stubEnv('SCIM_BEARER_TOKEN', token);
    vi.stubEnv('SCIM_CONNECTION_ID', 'entra-contoso');

    expect((await readScim())?.connectionId).toBe('entra-contoso');
  });

  it.each(['IDENTITY_USERS_MODE', 'IDENTITY_TEAMS_MODE'])('is a provisioning source for %s=external', async (name) => {
    vi.stubEnv('SCIM_BEARER_TOKEN', token);
    vi.stubEnv(name, 'external');

    await expect(initializeAuthConfig()).resolves.toBeDefined();
  });

  it('is not a provisioning source for IDENTITY_APPLICATIONS_MODE=external', async () => {
    vi.stubEnv('SCIM_BEARER_TOKEN', token);
    vi.stubEnv('IDENTITY_APPLICATIONS_MODE', 'external');

    await expect(initializeAuthConfig()).rejects.toThrow(
      'IDENTITY_APPLICATIONS_MODE=external needs a provisioning source',
    );
  });

  it.each([
    [
      { SCIM_BEARER_TOKEN: 'too-short-0123456789' },
      'SCIM_BEARER_TOKEN must be at least 32 characters, got 20. Generate one with: openssl rand -base64 48',
    ],
    [
      { SCIM_BEARER_TOKEN: token, SCIM_CONNECTION_ID: 'Entra Contoso' },
      'SCIM_CONNECTION_ID may only contain lowercase letters, numbers and hyphens, got "Entra Contoso"',
    ],
  ])('fails startup on %o', async (env, message) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);

    await expect(initializeAuthConfig()).rejects.toThrow(message);
  });
});

describe('SYNC_BEARER_TOKEN', () => {
  const token = 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ';

  it('is off when unset', async () => {
    expect((await initializeAuthConfig()).syncToken).toBeUndefined();
  });

  it('reads the token', async () => {
    vi.stubEnv('SYNC_BEARER_TOKEN', token);

    expect((await initializeAuthConfig()).syncToken).toBe(token);
  });

  it('fails startup on a short token', async () => {
    vi.stubEnv('SYNC_BEARER_TOKEN', 'too-short');

    await expect(initializeAuthConfig()).rejects.toThrow('SYNC_BEARER_TOKEN must be at least 32 characters, got 9');
  });

  it('is a provisioning source for IDENTITY_APPLICATIONS_MODE=external, and warns while teams are local', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('SYNC_BEARER_TOKEN', token);
    vi.stubEnv('IDENTITY_APPLICATIONS_MODE', 'external');

    await expect(initializeAuthConfig()).resolves.toBeDefined();
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('IDENTITY_TEAMS_MODE is local'));
    warn.mockRestore();
  });

  it.each(['IDENTITY_USERS_MODE', 'IDENTITY_TEAMS_MODE'])(
    'is not a provisioning source for %s=external',
    async (name) => {
      vi.stubEnv('SYNC_BEARER_TOKEN', token);
      vi.stubEnv(name, 'external');

      await expect(initializeAuthConfig()).rejects.toThrow(`${name}=external needs a provisioning source`);
    },
  );
});
