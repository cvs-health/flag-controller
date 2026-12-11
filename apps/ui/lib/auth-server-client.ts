// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { createAppAuthClient } from './auth-client';

export const authClient = createAppAuthClient(process.env.BETTER_AUTH_URL || 'http://localhost:8080');
