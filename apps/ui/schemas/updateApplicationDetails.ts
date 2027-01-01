// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';

import { descriptionFieldSchema } from './common';

export const updateApplicationDetailsSchema = z.object({
  description: descriptionFieldSchema,
  applicationId: z.string().min(1),
});

export type UpdateApplicationDetailsForm = z.infer<typeof updateApplicationDetailsSchema>;
