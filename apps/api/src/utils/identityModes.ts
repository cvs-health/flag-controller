// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { IDENTITY_MANAGED_DETAILS, IdentityMode, type IdentityModes } from 'shared-types';

import { IdentityManagedError } from '../errors/AppError.js';

/**
 * Entities a registered provisioning source (SCIM, the bulk endpoint) can manage. Startup refuses an
 * external mode for any entity not listed here. Signing in through SSO doesn't provision anything.
 */
export const PROVISIONED_ENTITIES: ReadonlySet<keyof IdentityModes> = new Set();

/**
 * Refuses a write to an entity the identity provider owns. Call it after assertCanWrite, so callers
 * without access get the usual 403 Forbidden. The order isn't a security boundary: the modes are
 * public through GET /api/config.
 */
export function assertLocallyManaged(modes: IdentityModes, entity: keyof IdentityModes) {
  if (modes[entity] === IdentityMode.External) {
    throw new IdentityManagedError({
      message: `Cannot write ${entity}: IDENTITY_${entity.toUpperCase()}_MODE is external`,
      detail: IDENTITY_MANAGED_DETAILS[entity],
      context: { entity },
    });
  }
}
