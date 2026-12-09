// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APIError } from 'better-auth/api';
import { LOCAL_IDENTITY_MODES } from 'shared-types';
import { describe, expect, it } from 'vitest';

import { assertCanSignUp } from '../identityModes.js';

const externalUsers = { ...LOCAL_IDENTITY_MODES, users: 'external' as const };

describe('assertCanSignUp', () => {
  it('allows sign-up when IDENTITY_USERS_MODE=local', () => {
    expect(() => assertCanSignUp(LOCAL_IDENTITY_MODES)).not.toThrow();
  });

  it('refuses with the IDENTITY_MANAGED code when IDENTITY_USERS_MODE=external', () => {
    expect(() => assertCanSignUp(externalUsers)).toThrow(APIError);
    expect(() => assertCanSignUp(externalUsers)).toThrow(
      expect.objectContaining({ body: expect.objectContaining({ code: 'IDENTITY_MANAGED' }) }),
    );
  });
});
