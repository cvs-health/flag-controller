// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import build from 'test/app.js';
import { mockServices } from 'test/testUtils.js';

describe('get/segments/:segmentId/flag-target-counts', () => {
  it('requests the route successfully', async () => {
    const app = build();
    const counts = [{ count: 2, environmentId: 'environment-id' }];

    vi.mocked(mockServices.segments.getSegmentFlagTargetCounts).mockResolvedValue(counts);

    const response = await app.inject({
      method: 'GET',
      url: '/segments/segmentId/flag-target-counts',
      headers: {
        authorization: 'Bearer 1',
      },
    });

    await app.close();

    expect(app.services.segmentsService.getSegmentFlagTargetCounts).toHaveBeenCalledExactlyOnceWith('segmentId');
    expect(response.statusCode).toEqual(200);
    expect(response.json()).toEqual(counts);
  });
});
