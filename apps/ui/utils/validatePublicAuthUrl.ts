// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

function validatePublicAuthUrl(publicAuthUrl: string | undefined): string {
  if (!publicAuthUrl) {
    throw new Error('PUBLIC_BETTER_AUTH_URL must be configured');
  }

  const parsedAuthUrl = URL.parse(publicAuthUrl);
  if (!parsedAuthUrl || !['http:', 'https:'].includes(parsedAuthUrl.protocol)) {
    throw new Error('PUBLIC_BETTER_AUTH_URL must be an HTTP(S) URL');
  }

  return publicAuthUrl;
}

export default validatePublicAuthUrl;
