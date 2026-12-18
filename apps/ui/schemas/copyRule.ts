// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';

export enum CopyRuleStep {
  Confirmation = 'confirmation',
  DuplicateKey = 'duplicateKey',
}

export const copyRuleSchema = z.object({
  newRuleKey: z.string().min(1, 'Rule key is required.'),
  existingRuleId: z.string().min(1),
  toEnvironmentId: z.string().min(1),
});

export type CopyRuleForm = z.infer<typeof copyRuleSchema>;
