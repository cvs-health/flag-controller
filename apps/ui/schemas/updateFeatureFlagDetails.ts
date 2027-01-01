// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';

import { descriptionFieldSchema } from './common';

export const updateFeatureFlagDetailsSchema = z.object({
  description: descriptionFieldSchema,
  featureFlagId: z.string().min(1),
});

export type UpdateFeatureFlagDetailsForm = z.infer<typeof updateFeatureFlagDetailsSchema>;
