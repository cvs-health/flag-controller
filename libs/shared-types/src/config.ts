// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

export interface AuthProvider {
  id: string;
  label?: string;
  kind: 'social' | 'oidc';
}

/** local: managed in Flag Controller. external: owned by the identity provider, so local writes are refused. */
export const IdentityMode = {
  Local: 'local',
  External: 'external',
} as const;

export type IdentityMode = (typeof IdentityMode)[keyof typeof IdentityMode];

export interface IdentityModes {
  users: IdentityMode;
  /** Covers team memberships too: an IdP that owns teams also owns who is in them. */
  teams: IdentityMode;
  applications: IdentityMode;
}

/** Flag Controller owns everything: the default until configuration hands an entity to the identity provider. */
export const LOCAL_IDENTITY_MODES: IdentityModes = {
  users: IdentityMode.Local,
  teams: IdentityMode.Local,
  applications: IdentityMode.Local,
};

/** Why a write is refused when the identity provider owns the entity. The API's errors and the UI's tooltips share it. */
export const IDENTITY_MANAGED_DETAILS: Record<keyof IdentityModes, string> = {
  users: 'Your account has not been provisioned by your identity provider.',
  teams: 'Teams and their members are managed by your identity provider.',
  applications: 'Applications are managed by your identity provider.',
};

export interface PublicConfig {
  authProviders: AuthProvider[];
  features: Record<string, unknown>;
  modes: IdentityModes;
}
