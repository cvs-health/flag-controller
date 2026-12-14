// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { IdentityMode, type IdentityModes } from 'shared-types';

import { IdentityManagedError } from '../errors/AppError.js';

export const IDENTITY_MANAGED_DETAILS: Record<keyof IdentityModes, string> = {
  teams: 'Teams and their members are managed by your identity provider.',
  applications: 'Applications are managed by your identity provider.',
};

/** Refuses a write to an entity the identity provider owns. */
export function assertLocallyManaged(modes: IdentityModes, entity: keyof IdentityModes) {
  if (modes[entity] === IdentityMode.External) {
    throw new IdentityManagedError({
      message: `Cannot write ${entity}: IDENTITY_${entity.toUpperCase()}_MODE is external`,
      detail: IDENTITY_MANAGED_DETAILS[entity],
      context: { entity },
    });
  }
}
