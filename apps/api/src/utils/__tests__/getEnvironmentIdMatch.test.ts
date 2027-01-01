// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import getEnvironmentIdMatch from '../getEnvironmentIdMatch.js';
import { ValidationError } from '../../errors/AppError.js';

describe('getEnvironmentIdMatch', () => {
  it('returns the matched target environment id', () => {
    expect(getEnvironmentIdMatch(new Map([['source-id', 'target-id']]), 'source-id')).toEqual('target-id');
  });

  it('throws when no matching environment id exists', () => {
    expect(() => getEnvironmentIdMatch(new Map(), 'source-id')).toThrow(
      new ValidationError({
        message: 'Environment with id of source-id has no matching entry.',
      }),
    );
  });
});
