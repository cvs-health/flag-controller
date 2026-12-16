// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import build from 'test/app.js';
import { mockServices } from 'test/testUtils.js';
import { user } from 'test/setup.js';

describe('post/rules/:ruleId/copy', () => {
  it('duplicates a rule successfully', async () => {
    const app = build();
    const body = {
      newRuleKey: 'copied-rule',
      toEnvironmentId: 'target-environment',
    };
    const copiedRule = {
      conditions: [],
      createdAt: new Date('2026-12-15T15:00:00.000Z'),
      deletedAt: null,
      environmentId: body.toEnvironmentId,
      flagId: 'feature-flag-id',
      flagKey: 'feature-flag-key',
      id: 'copied-rule-id',
      key: body.newRuleKey,
      orderPosition: 0,
      segmentId: null,
      segmentKey: null,
      serveFractional: null,
      serveFractionalId: null,
      serveVariationId: 'variation-id',
      serveVariationKey: 'variation-key',
      updatedAt: new Date('2026-12-15T15:00:00.000Z'),
    };

    vi.mocked(mockServices.rulesService.duplicateRule).mockResolvedValue(copiedRule);

    const response = await app.inject({
      method: 'POST',
      url: '/rules/source-rule/copy',
      body,
    });

    await app.close();

    expect(app.services.rulesService.duplicateRule).toHaveBeenCalledExactlyOnceWith(
      {
        existingRuleId: 'source-rule',
        newRuleKey: body.newRuleKey,
        toEnvironmentId: body.toEnvironmentId,
      },
      user.id,
    );
    expect(response.statusCode).toEqual(201);
    expect(response.json()).toEqual({
      conditions: [],
      createdAt: '2026-12-15T15:00:00.000Z',
      deletedAt: null,
      environmentId: body.toEnvironmentId,
      flagId: 'feature-flag-id',
      flagKey: 'feature-flag-key',
      id: 'copied-rule-id',
      key: body.newRuleKey,
      orderPosition: 0,
      segmentId: null,
      segmentKey: null,
      serveFractional: null,
      serveFractionalId: null,
      serveVariationId: 'variation-id',
      serveVariationKey: 'variation-key',
      updatedAt: '2026-12-15T15:00:00.000Z',
    });
  });

  it('returns 400 when required body fields are missing', async () => {
    const app = build();

    const response = await app.inject({
      method: 'POST',
      url: '/rules/source-rule/copy',
      body: { toEnvironmentId: 'target-environment' },
    });

    await app.close();

    expect(response.statusCode).toEqual(400);
  });
});
