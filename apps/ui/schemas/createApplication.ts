// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APPLICATION_NAME_MAX_LENGTH } from 'shared-constants';
import { z } from 'zod';

import { lowercaseKebabCasePattern } from '../constants/common';

export const createApplicationSchema = z.object({
  applicationName: z
    .string()
    .max(APPLICATION_NAME_MAX_LENGTH, `Application name must be ${APPLICATION_NAME_MAX_LENGTH} characters or less.`)
    .min(1, 'You must add an application name.')
    .regex(lowercaseKebabCasePattern, 'Use lowercase letters, numbers, and hyphens only (e.g., my-app-name).'),
  teamId: z.string().min(1, 'You must select a team.'),
});

export type CreateApplicationForm = z.infer<typeof createApplicationSchema>;
