// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { APIError } from 'better-auth/api';
import { ErrorCode, IDENTITY_MANAGED_DETAILS, IdentityMode, type IdentityModes } from 'shared-types';

import { IdentityManagedError } from '../errors/AppError.js';

// Better Auth endpoints that write what the identity provider owns. Server-side auth.api calls don't
// go through authHandler, so provisioning can still use them.
export const AUTH_PATH_ENTITIES: ReadonlyMap<string, keyof IdentityModes> = new Map<string, keyof IdentityModes>([
  ['/update-user', 'users'],
  ['/organization/create-team', 'teams'],
  ['/organization/update-team', 'teams'],
  ['/organization/remove-team', 'teams'],
  ['/organization/add-team-member', 'teams'],
  ['/organization/remove-team-member', 'teams'],
  // Each of these also changes team memberships.
  ['/organization/create', 'teams'],
  ['/organization/delete', 'teams'],
  ['/organization/invite-member', 'teams'],
  ['/organization/accept-invitation', 'teams'],
  ['/organization/leave', 'teams'],
  ['/organization/remove-member', 'teams'],
]);

/**
 * Entities a registered provisioning source (SCIM, the bulk endpoint) can manage. Startup refuses an
 * external mode for any entity not listed here. Signing in through SSO doesn't provision anything.
 */
export const PROVISIONED_ENTITIES: ReadonlySet<keyof IdentityModes> = new Set();

/**
 * Refuses a write to an entity the identity provider owns. Check access first where Flag Controller checks it, so
 * callers without access get the usual 403 Forbidden. Better Auth checks access inside its own endpoints, so
 * authHandler refuses those before they run. The order isn't a security boundary: the modes are public through
 * GET /api/config.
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

/** Refuses a Better Auth endpoint, given its path below the auth base path, that writes an entity the identity provider owns. */
export function assertAuthPathLocallyManaged(modes: IdentityModes, path: string) {
  const entity = AUTH_PATH_ENTITIES.get(path);
  if (entity) {
    assertLocallyManaged(modes, entity);
  }
}

/**
 * When users are externally managed, sign-in can create a local account only if no users exist yet. This lets the
 * first user complete the initial setup. Later sign-ins need an existing account.
 * Better Auth sends a refused sign-in back to the login page with this code.
 */
export function assertCanSignUp(modes: IdentityModes, userCount: number) {
  // shortcut: two first sign-ins at the same moment can both get in; fine for a one-time setup, lock if it matters.
  if (modes.users === IdentityMode.External && userCount > 0) {
    throw new APIError('FORBIDDEN', { code: ErrorCode.IdentityManaged, message: IDENTITY_MANAGED_DETAILS.users });
  }
}
