// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';

import { lowercaseKebabCasePattern } from '../constants/common';

export const copyFeatureFlagSchema = z.object({
  targetApplicationId: z.string().min(1, 'Application is required.'),
  featureFlagId: z.string().min(1, 'Feature flag ID is required.'),
  description: z.string().min(1, 'Description is required.'),
  key: z
    .string()
    .min(1, 'Flag key is required.')
    .regex(lowercaseKebabCasePattern, 'Use lowercase letters, numbers, and hyphens only (e.g., my-feature-flag).'),
});

export type CopyFeatureFlagForm = z.infer<typeof copyFeatureFlagSchema>;
