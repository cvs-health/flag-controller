// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { FeatureFlagType } from 'shared-types';

import build from 'test/app.js';
import { mockServices } from 'test/testUtils.js';
import { user } from 'test/setup.js';

describe('post/feature-flags/:featureFlagId/copy', () => {
  it('duplicates a feature flag', async () => {
    const body = {
      description: 'Copied feature flag',
      key: 'copied-flag',
      targetApplicationId: 'target-id',
    };
    const copiedFlag = {
      applicationId: body.targetApplicationId,
      archived: false,
      createdAt: new Date('2026-12-15T15:00:00.000Z'),
      deletedAt: null,
      description: body.description,
      id: 'copied-flag-id',
      key: body.key,
      type: FeatureFlagType.Boolean,
      updatedAt: new Date('2026-12-15T15:00:00.000Z'),
    };
    vi.mocked(mockServices.featureFlagService.duplicateFeatureFlag).mockResolvedValue(copiedFlag);

    const app = build();
    const response = await app.inject({
      method: 'POST',
      url: '/feature-flags/source-flag/copy',
      body,
    });

    await app.close();

    expect(mockServices.featureFlagService.duplicateFeatureFlag).toHaveBeenCalledExactlyOnceWith(
      'source-flag',
      body,
      user.id,
    );
    expect(response.statusCode).toEqual(201);
    expect(response.json()).toEqual({
      ...copiedFlag,
      createdAt: copiedFlag.createdAt.toISOString(),
      updatedAt: copiedFlag.updatedAt.toISOString(),
    });
  });
});
