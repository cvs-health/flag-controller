// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import getVariationIdMatch from '../getVariationIdMatch.js';
import { ValidationError } from '../../errors/AppError.js';

describe('getVariationIdMatch', () => {
  it('returns the matched target variation id', () => {
    expect(getVariationIdMatch(new Map([['source-id', 'target-id']]), 'source-id')).toEqual('target-id');
  });

  it('throws when no matching target variation id exists', () => {
    expect(() => getVariationIdMatch(new Map(), 'source-id')).toThrow(
      new ValidationError({
        message: 'Source variation with id of source-id has no matching target variation.',
      }),
    );
  });
});
