// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ErrorCode } from 'shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import copyFeatureFlag from '../copyFeatureFlag';
import resolvePromiseWithData from '../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../test/resolvePromiseWithProblem';
import { ActionStatus } from '../../typings/common';
import { postCopyFeatureFlagUrl } from '../../api/requests/postCopyFeatureFlag';

describe('copyFeatureFlag', () => {
  const form = {
    description: 'Copied flag',
    featureFlagId: 'flag-id',
    key: 'copied-flag',
    targetApplicationId: 'application-id',
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('duplicates a flag and clears previous errors', async () => {
    const fetch = vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(undefined));
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });
    const result = await copyFeatureFlag(
      {
        form,
        status: ActionStatus.Error,
        errors: { actionError: { title: 'System error', subtitle: 'Previous error' } },
      },
      formData,
    );

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${process.env.API_BASE_URL}${postCopyFeatureFlagUrl(form.featureFlagId)}`,
      {
        body: JSON.stringify({
          description: form.description,
          key: form.key,
          targetApplicationId: form.targetApplicationId,
        }),
        headers: expect.any(Object),
        method: 'POST',
      },
    );
    expect(result).toEqual({ form, status: ActionStatus.Success });
  });

  it('returns field errors without submitting invalid form data', async () => {
    const fetch = vi.spyOn(global, 'fetch');
    const invalidForm = { ...form, description: '', targetApplicationId: '' };
    const formData = new FormData();
    Object.entries(invalidForm).forEach(([key, value]) => {
      formData.append(key, value);
    });
    const result = await copyFeatureFlag({ form, status: ActionStatus.Idle }, formData);

    expect(fetch).not.toHaveBeenCalled();
    expect(result).toEqual({
      form: invalidForm,
      errors: {
        fieldErrors: {
          description: ['Description is required.'],
          targetApplicationId: ['Application is required.'],
        },
        formErrors: [],
      },
      status: ActionStatus.Error,
    });
  });

  it('returns a system error when the API fails', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal));
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const result = await copyFeatureFlag({ form, status: ActionStatus.Idle }, formData);

    expect(result).toEqual({
      form,
      errors: {
        actionError: {
          title: 'System error',
          subtitle: 'Something went wrong on our end. Try again in a moment.',
        },
      },
      status: ActionStatus.Error,
    });
  });
});
