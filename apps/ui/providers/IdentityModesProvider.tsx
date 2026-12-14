// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { createContext, type ReactNode, useContext } from 'react';
import { IDENTITY_MANAGED_DETAILS, IdentityMode, type IdentityModes } from 'shared-types';

const IdentityModesContext = createContext<IdentityModes | null>(null);

interface IdentityModesProviderProps {
  children: ReactNode;
  modes: IdentityModes;
}

export function IdentityModesProvider({ modes, children }: IdentityModesProviderProps) {
  return <IdentityModesContext.Provider value={modes}>{children}</IdentityModesContext.Provider>;
}

/** Whether the identity provider owns this entity, so Flag Controller disables its write controls, and why. */
export function useIdentityManaged(entity: keyof IdentityModes) {
  const modes = useContext(IdentityModesContext);

  if (!modes) {
    throw new Error('IdentityModesProvider is missing');
  }

  return { managed: modes[entity] === IdentityMode.External, reason: IDENTITY_MANAGED_DETAILS[entity] };
}
