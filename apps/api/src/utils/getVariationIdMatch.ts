// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ValidationError } from '../errors/AppError.js';

export default function getVariationIdMatch(variationMap: Map<string, string>, variationId: string) {
  const variationIdMatch = variationMap.get(variationId);

  if (!variationIdMatch) {
    throw new ValidationError({
      message: `Source variation with id of ${variationId} has no matching target variation.`,
    });
  }

  return variationIdMatch;
}
