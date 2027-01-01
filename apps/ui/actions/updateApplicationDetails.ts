// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use server';

import { z } from 'zod';

import patchApplication from '../api/requests/patchApplication';
import { updateApplicationDetailsSchema, type UpdateApplicationDetailsForm } from '../schemas/updateApplicationDetails';
import { type ActionState, ActionStatus } from '../typings/common';
import { actionErrorsFrom } from '../utils/actionErrorsFrom';

export type UpdateApplicationDetailsState = ActionState<UpdateApplicationDetailsForm>;

async function updateApplicationDetails(
  prevState: UpdateApplicationDetailsState,
  formData?: FormData,
): Promise<UpdateApplicationDetailsState> {
  // Invoking the form action without formData means the status should reset
  if (!formData) {
    return {
      ...prevState,
      status: ActionStatus.Idle,
    };
  }

  const rawFormData = Object.fromEntries(formData.entries());
  const validatedFields = updateApplicationDetailsSchema.safeParse(rawFormData);

  if (!validatedFields.success) {
    return {
      ...prevState,
      form: rawFormData as UpdateApplicationDetailsForm,
      errors: z.flattenError(validatedFields.error),
      status: ActionStatus.Error,
    };
  }

  const parsedFormData = validatedFields.data;
  const requestPayload = {
    applicationId: parsedFormData.applicationId,
    body: {
      description: parsedFormData.description,
    },
  };

  try {
    await patchApplication(requestPayload);

    return {
      form: parsedFormData,
      status: ActionStatus.Success,
    };
  } catch (error) {
    return {
      ...prevState,
      form: parsedFormData,
      errors: actionErrorsFrom<UpdateApplicationDetailsForm>(error, { title: 'System error' }),
      status: ActionStatus.Error,
    };
  }
}

export default updateApplicationDetails;
