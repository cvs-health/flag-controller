// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { createContext, type ReactNode, useContext } from 'react';
import { IdentityMode, type IdentityModes } from 'shared-types';

const IdentityModesContext = createContext<IdentityModes | null>(null);

export const APPLICATIONS_MANAGED_LABEL = 'Applications are created in your identity provider';

interface IdentityModesProviderProps {
  children: ReactNode;
  modes: IdentityModes;
}

export function IdentityModesProvider({ modes, children }: IdentityModesProviderProps) {
  return <IdentityModesContext.Provider value={modes}>{children}</IdentityModesContext.Provider>;
}

/** Whether the identity provider owns this entity, so Flag Controller disables its write controls. */
export function useIsIdentityManaged(entity: keyof IdentityModes) {
  const modes = useContext(IdentityModesContext);

  if (!modes) {
    throw new Error('IdentityModesProvider is missing');
  }

  return modes[entity] === IdentityMode.External;
}
