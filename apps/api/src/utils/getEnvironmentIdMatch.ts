// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ValidationError } from '../errors/AppError.js';

export default function getEnvironmentIdMatch(environmentMap: Map<string, string>, environmentId: string) {
  const environmentIdMatch = environmentMap.get(environmentId);

  if (!environmentIdMatch) {
    throw new ValidationError({
      message: `Environment with id of ${environmentId} has no matching entry.`,
    });
  }

  return environmentIdMatch;
}
