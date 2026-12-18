// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { ErrorCode, LOCAL_IDENTITY_MODES } from 'shared-types';

import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../../test/resolvePromiseWithProblem';
import getIdentityModes from '../getIdentityModes';

describe('getIdentityModes', () => {
  it('returns the modes from the API config', async () => {
    const modes = { teams: 'external', applications: 'local' };
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData({ authProviders: [], features: {}, modes }));

    await expect(getIdentityModes()).resolves.toEqual(modes);
  });

  it('falls back to local modes when the config request fails', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal));

    await expect(getIdentityModes()).resolves.toEqual(LOCAL_IDENTITY_MODES);
  });
});
