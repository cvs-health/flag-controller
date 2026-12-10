// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import postCopyRule, { postCopyRuleUrl } from '../postCopyRule';

describe('postCopyRule', () => {
  it('should call the api', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(undefined));
    const payload = {
      existingRuleId: 'rule-id',
      newRuleKey: 'copied-rule',
      toEnvironmentId: 'target-environment',
    };

    await postCopyRule(payload);

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${process.env.API_BASE_URL}${postCopyRuleUrl(payload.existingRuleId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ newRuleKey: payload.newRuleKey, toEnvironmentId: payload.toEnvironmentId }),
        headers: {
          'Content-Type': 'application/json',
          cookie: '',
        },
      },
    );
  });
});
