// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { IDENTITY_MANAGED_DETAILS, IdentityMode, type IdentityModes } from 'shared-types';

import useGetApiConfigQuery from '../api/queries/useGetApiConfigQuery';

export const IDENTITY_MODES_UNKNOWN = 'Unavailable until the identity settings load.';

/**
 * Whether to withhold this entity's write controls, and why.
 * Until the config loads, ownership is unknown, so `managed` is true: a failed read never enables a write.
 */
function useIdentityManaged(entity: keyof IdentityModes) {
  const { data } = useGetApiConfigQuery();

  if (!data) {
    return { managed: true, reason: IDENTITY_MODES_UNKNOWN };
  }

  return { managed: data.modes[entity] === IdentityMode.External, reason: IDENTITY_MANAGED_DETAILS[entity] };
}

export default useIdentityManaged;
