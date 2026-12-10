// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import validatePublicAuthUrl from '../validatePublicAuthUrl';

describe('validatePublicAuthUrl', () => {
  it.each(['http://localhost:8080', 'https://auth.example.com'])('accepts %s', (url) => {
    expect(validatePublicAuthUrl(url)).toBe(url);
  });

  it.each([undefined, ''])('rejects a missing URL', (url) => {
    expect(() => validatePublicAuthUrl(url)).toThrow('PUBLIC_BETTER_AUTH_URL must be configured');
  });

  it.each(['not-a-url', 'ftp://example.com'])('rejects invalid URL %s', (url) => {
    expect(() => validatePublicAuthUrl(url)).toThrow('PUBLIC_BETTER_AUTH_URL must be an HTTP(S) URL');
  });
});
