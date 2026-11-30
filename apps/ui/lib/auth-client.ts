// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';
import { organizationPluginOptions } from 'shared-constants';

export function createAppAuthClient(baseURL: string) {
  return createAuthClient({
    baseURL,
    plugins: [organizationClient(organizationPluginOptions)],
  });
}

export type AuthClient = ReturnType<typeof createAppAuthClient>;
