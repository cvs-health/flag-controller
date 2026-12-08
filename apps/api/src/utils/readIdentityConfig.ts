// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { IdentityMode, type IdentityModes } from 'shared-types';

import { fail, readBoolean, readChoice } from './authEnv.js';

/** `provisioned` lists the entities a configured source supplies, such as users from SCIM. */
export function readIdentityConfig(provisioned: readonly (keyof IdentityModes)[] = []) {
  const choices = Object.values(IdentityMode);
  const modes = {
    users: readChoice('IDENTITY_USERS_MODE', choices, IdentityMode.Local),
    teams: readChoice('IDENTITY_TEAMS_MODE', choices, IdentityMode.Local),
    applications: readChoice('IDENTITY_APPLICATIONS_MODE', choices, IdentityMode.Local),
  };

  const unprovisioned = (Object.keys(modes) as (keyof IdentityModes)[])
    .filter((entity) => modes[entity] === IdentityMode.External && !provisioned.includes(entity))
    .map((entity) => `IDENTITY_${entity.toUpperCase()}_MODE=external`);

  if (unprovisioned.length) {
    fail(`${unprovisioned.join(', ')} needs a provisioning source, and none is configured for it`);
  }

  // The default team only exists, and joining it is only allowed, when Flag Controller owns teams.
  const defaultTeamPossible = modes.teams === IdentityMode.Local;
  const defaultTeam = readBoolean('IDENTITY_DEFAULT_TEAM', defaultTeamPossible);

  if (defaultTeam && !defaultTeamPossible) {
    fail('IDENTITY_DEFAULT_TEAM=true needs IDENTITY_TEAMS_MODE=local');
  }

  return { modes, defaultTeam };
}
