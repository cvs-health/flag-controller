// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use server';

import { z } from 'zod';

import postCopyRule from '../api/requests/postCopyRule';
import { actionErrorsFrom } from '../utils/actionErrorsFrom';
import { type ActionState, ActionStatus } from '../typings/common';
import { type CopyRuleForm, copyRuleSchema } from '../schemas/copyRule';

export type CopyRuleActionState = ActionState<CopyRuleForm>;

async function copyRule(prevState: CopyRuleActionState, formData: FormData): Promise<CopyRuleActionState> {
  const rawFormData = Object.fromEntries(formData.entries());
  const validatedFields = copyRuleSchema.safeParse({
    existingRuleId: rawFormData.existingRuleId,
    newRuleKey: rawFormData.newRuleKey,
    toEnvironmentId: rawFormData.toEnvironmentId,
  });
  console.log('raw form data', rawFormData);
  console.log('validated fields', validatedFields);

  if (!validatedFields.success) {
    return {
      ...prevState,
      form: rawFormData as CopyRuleForm,
      errors: z.flattenError(validatedFields.error),
      status: ActionStatus.Error,
    };
  }

  const parsedFormData = validatedFields.data;
  console.log('parsed form data', parsedFormData);

  try {
    console.log('calling');
    await postCopyRule({
      existingRuleId: parsedFormData.existingRuleId,
      newRuleKey: parsedFormData.newRuleKey,
      toEnvironmentId: parsedFormData.toEnvironmentId,
    });

    return {
      form: parsedFormData,
      status: ActionStatus.Success,
    };
  } catch (error) {
    console.log('error', error);
    return {
      ...prevState,
      form: parsedFormData,
      errors: actionErrorsFrom<CopyRuleForm>(error, { title: 'System error' }),
      status: ActionStatus.Error,
    };
  }
}

export default copyRule;
