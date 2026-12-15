// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APIError } from 'better-auth/api';
import { LOCAL_IDENTITY_MODES } from 'shared-types';
import { describe, expect, it, vi } from 'vitest';

import { assertCanSignUp } from '../identityModes.js';

const externalUsers = { ...LOCAL_IDENTITY_MODES, users: 'external' as const };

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
