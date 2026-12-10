// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ErrorCode, FieldErrorCode } from 'shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import copyRule from '../copyRule';
import resolvePromiseWithData from '../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../test/resolvePromiseWithProblem';
import { postCopyRuleUrl } from '../../api/requests/postCopyRule';
import { ActionStatus } from '../../typings/common';
import { CopyRuleStep } from '../../schemas/copyRule';

describe('copyRule', () => {
  const form = {
    existingRuleId: 'rule-id',
    newRuleKey: 'copied-rule',
    toEnvironmentId: 'environment-id',
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('copies a rule successfully', async () => {
    const fetch = vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(undefined));
    const formData = new FormData();

    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const result = await copyRule({ form, status: ActionStatus.Idle }, formData);

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${process.env.API_BASE_URL}${postCopyRuleUrl(form.existingRuleId)}`,
      {
        body: JSON.stringify({
          newRuleKey: form.newRuleKey,
          toEnvironmentId: form.toEnvironmentId,
        }),
        headers: expect.any(Object),
        method: 'POST',
      },
    );
    expect(result).toEqual({
      form,
      status: ActionStatus.Success,
      step: CopyRuleStep.Confirmation,
    });
  });

  it('returns field errors without submitting invalid form data', async () => {
    const fetch = vi.spyOn(global, 'fetch');
    const invalidForm = { ...form, newRuleKey: '' };
    const formData = new FormData();

    Object.entries(invalidForm).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const prevState = { form, status: ActionStatus.Idle };
    const result = await copyRule(prevState, formData);

    expect(fetch).not.toHaveBeenCalled();
    expect(result).toEqual({
      ...prevState,
      form: invalidForm,
      errors: {
        fieldErrors: { newRuleKey: ['Rule key is required.'] },
        formErrors: [],
      },
      status: ActionStatus.Error,
    });
  });

  it(`moves to ${CopyRuleStep.DuplicateKey} step when the API reports a duplicate key`, async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      resolvePromiseWithProblem(ErrorCode.Validation, {
        detail: 'A rule with the same key already exists in the target environment.',
        errors: [{ field: 'newRuleKey', code: FieldErrorCode.Duplicate }],
      }),
    );
    const prevState = { form, status: ActionStatus.Idle };
    const formData = new FormData();

    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const result = await copyRule(prevState, formData);

    expect(result).toEqual({
      ...prevState,
      form,
      errors: {
        fieldErrors: { newRuleKey: ['This value is already in use.'] },
        actionError: {
          title: 'System error',
          subtitle: 'A rule with the same key already exists in the target environment.',
        },
      },
      status: ActionStatus.Error,
      step: CopyRuleStep.DuplicateKey,
    });
  });

  it('preserves the current step for other API errors', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal));
    const prevState = { form, status: ActionStatus.Idle, step: CopyRuleStep.DuplicateKey };
    const formData = new FormData();

    Object.entries(form).forEach(([key, value]) => {
      formData.append(key, value);
    });

    const result = await copyRule(prevState, formData);

    expect(result).toEqual({
      ...prevState,
      form,
      errors: {
        actionError: {
          title: 'System error',
          subtitle: 'Something went wrong on our end. Try again in a moment.',
        },
      },
      status: ActionStatus.Error,
      step: CopyRuleStep.DuplicateKey,
    });
  });
});
