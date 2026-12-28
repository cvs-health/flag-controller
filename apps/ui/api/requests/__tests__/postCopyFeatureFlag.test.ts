// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import postCopyFeatureFlag, { postCopyFeatureFlagUrl } from '../postCopyFeatureFlag';

describe('postCopyFeatureFlag', () => {
  it('should call the api', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(undefined));
    const payload = {
      description: 'Copied feature flag',
      featureFlagId: 'flag-id',
      key: 'flag-copy',
      targetApplicationId: 'target-application-id',
    };

    await postCopyFeatureFlag(payload);

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${process.env.API_BASE_URL}${postCopyFeatureFlagUrl(payload.featureFlagId)}`,
      {
        method: 'POST',
        body: JSON.stringify({
          description: payload.description,
          key: payload.key,
          targetApplicationId: payload.targetApplicationId,
        }),
        headers: {
          'Content-Type': 'application/json',
          cookie: '',
        },
      },
    );
  });
});
