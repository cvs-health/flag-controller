// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APIError } from 'better-auth/api';
import { LOCAL_IDENTITY_MODES } from 'shared-types';
import { describe, expect, it, vi } from 'vitest';

import { IdentityManagedError } from '../../errors/AppError.js';
import { AUTH_PATH_ENTITIES, assertAuthPathLocallyManaged, assertCanSignUp } from '../identityModes.js';

const externalUsers = { ...LOCAL_IDENTITY_MODES, users: 'external' as const };

describe('assertAuthPathLocallyManaged', () => {
  const managedPaths = [...AUTH_PATH_ENTITIES];

  it.each(managedPaths)('refuses %s when %s are external', (path, entity) => {
    expect(() => assertAuthPathLocallyManaged({ ...LOCAL_IDENTITY_MODES, [entity]: 'external' }, path)).toThrow(
      IdentityManagedError,
    );
  });

  it.each(managedPaths)('allows %s when every mode is local', (path) => {
    expect(() => assertAuthPathLocallyManaged(LOCAL_IDENTITY_MODES, path)).not.toThrow();
  });

  it.each(managedPaths)('allows %s when only the other entities are external', (path, entity) => {
    const others = { users: 'external', teams: 'external', applications: 'external', [entity]: 'local' } as const;

    expect(() => assertAuthPathLocallyManaged(others, path)).not.toThrow();
  });

  it.each(['/get-session', '/sign-in/social', '/organization/list-teams'])(
    'allows %s, which writes nothing the identity provider owns, in every mode',
    (path) => {
      const allExternal = { users: 'external', teams: 'external', applications: 'external' } as const;

      expect(() => assertAuthPathLocallyManaged(allExternal, path)).not.toThrow();
    },
  );
});

describe('assertCanSignUp', () => {
  it('allows sign-up when IDENTITY_USERS_MODE=local, without counting users', async () => {
    const countUsers = vi.fn();

    await expect(assertCanSignUp(LOCAL_IDENTITY_MODES, countUsers)).resolves.toBeUndefined();
    expect(countUsers).not.toHaveBeenCalled();
  });

  it('allows the first user to sign up when IDENTITY_USERS_MODE=external', async () => {
    await expect(assertCanSignUp(externalUsers, async () => 0)).resolves.toBeUndefined();
  });

  it('refuses later sign-ups with the IDENTITY_MANAGED code when IDENTITY_USERS_MODE=external', async () => {
    const signUp = assertCanSignUp(externalUsers, async () => 1);

    await expect(signUp).rejects.toBeInstanceOf(APIError);
    await expect(signUp).rejects.toMatchObject({ body: { code: 'IDENTITY_MANAGED' } });
  });
});
