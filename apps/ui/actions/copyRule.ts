// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use server';

import { z } from 'zod';

import postCopyRule from '../api/requests/postCopyRule';
import { actionErrorsFrom } from '../utils/actionErrorsFrom';
import { type ActionState, ActionStatus, type StepState } from '../typings/common';
import { type CopyRuleForm, CopyRuleStep, copyRuleSchema } from '../schemas/copyRule';
import { isApiError } from '../utils/ApiError';
import { FieldErrorCode } from 'shared-types';

export type CopyRuleActionState = ActionState<CopyRuleForm> & Partial<StepState<CopyRuleStep>>;

async function copyRule(prevState: CopyRuleActionState, formData: FormData): Promise<CopyRuleActionState> {
  const rawFormData = Object.fromEntries(formData.entries());
  const validatedFields = copyRuleSchema.safeParse({
    existingRuleId: rawFormData.existingRuleId,
    newRuleKey: rawFormData.newRuleKey,
    toEnvironmentId: rawFormData.toEnvironmentId,
  });

  if (!validatedFields.success) {
    return {
      ...prevState,
      form: rawFormData as CopyRuleForm,
      errors: z.flattenError(validatedFields.error),
      status: ActionStatus.Error,
    };
  }

  const parsedFormData = validatedFields.data;

  try {
    await postCopyRule({
      existingRuleId: parsedFormData.existingRuleId,
      newRuleKey: parsedFormData.newRuleKey,
      toEnvironmentId: parsedFormData.toEnvironmentId,
    });

    return {
      form: parsedFormData,
      status: ActionStatus.Success,
      step: CopyRuleStep.Confirmation,
    };
  } catch (error) {
    let step = prevState.step;

    if (
      isApiError(error) &&
      error.fieldErrors.some(
        (fieldError) => fieldError.field === 'newRuleKey' && fieldError.code === FieldErrorCode.Duplicate,
      )
    ) {
      step = CopyRuleStep.DuplicateKey;
    }

    return {
      ...prevState,
      form: parsedFormData,
      errors: actionErrorsFrom<CopyRuleForm>(error, { title: 'System error' }),
      status: ActionStatus.Error,
      step,
    };
  }
}

export default copyRule;
