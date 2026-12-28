// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use server';

import { z } from 'zod';

import postCopyFeatureFlag from '../api/requests/postCopyFeatureFlag';
import { actionErrorsFrom } from '../utils/actionErrorsFrom';
import { type ActionState, ActionStatus } from '../typings/common';
import { type CopyFeatureFlagForm, copyFeatureFlagSchema } from '../schemas/copyFeatureFlag';

export type CopyFeatureFlagActionState = ActionState<CopyFeatureFlagForm>;

async function copyFeatureFlag(
  prevState: CopyFeatureFlagActionState,
  formData: FormData,
): Promise<CopyFeatureFlagActionState> {
  const rawFormData = Object.fromEntries(formData.entries());
  const validatedFields = copyFeatureFlagSchema.safeParse({
    description: rawFormData.description,
    key: rawFormData.key,
    featureFlagId: rawFormData.featureFlagId,
    targetApplicationId: rawFormData.targetApplicationId,
  });

  if (!validatedFields.success) {
    return {
      ...prevState,
      form: rawFormData as CopyFeatureFlagForm,
      errors: z.flattenError(validatedFields.error),
      status: ActionStatus.Error,
    };
  }

  const parsedFormData = validatedFields.data;

  try {
    await postCopyFeatureFlag({
      description: parsedFormData.description,
      featureFlagId: parsedFormData.featureFlagId,
      targetApplicationId: parsedFormData.targetApplicationId,
      key: parsedFormData.key,
    });

    return {
      form: parsedFormData,
      status: ActionStatus.Success,
    };
  } catch (error) {
    return {
      ...prevState,
      form: parsedFormData,
      errors: actionErrorsFrom<CopyFeatureFlagForm>(error, { title: 'System error' }),
      status: ActionStatus.Error,
    };
  }
}

export default copyFeatureFlag;
