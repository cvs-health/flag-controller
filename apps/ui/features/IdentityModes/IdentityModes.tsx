// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { createContext, use } from 'react';
import { IdentityMode, type IdentityModes, LOCAL_IDENTITY_MODES } from 'shared-types';

/** Set by `Providers` from the modes the root layout reads from `/api/config`. */
export const IdentityModesContext = createContext<IdentityModes>(LOCAL_IDENTITY_MODES);

export const APPLICATIONS_MANAGED_LABEL = 'Applications are created in your identity provider';

/** Whether the identity provider owns this entity, so Flag Controller disables or hides its write controls. */
export function useIsIdentityManaged(entity: Exclude<keyof IdentityModes, 'users'>) {
  return use(IdentityModesContext)[entity] === IdentityMode.External;
}
