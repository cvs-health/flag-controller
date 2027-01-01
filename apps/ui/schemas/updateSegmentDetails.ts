// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';

import { descriptionFieldSchema } from './common';

export const updateSegmentDetailsSchema = z.object({
  description: descriptionFieldSchema,
  segmentId: z.string().min(1),
});

export type UpdateSegmentDetailsForm = z.infer<typeof updateSegmentDetailsSchema>;
