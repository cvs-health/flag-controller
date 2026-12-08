// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { NavigationGuardProvider } from 'next-navigation-guard';
import { OpenFeatureProvider } from '@openfeature/react-sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import type { IdentityModes } from 'shared-types';

import '../i18n';
import { IdentityModesContext } from '../features/IdentityModes/IdentityModes';

interface ProvidersProps {
  children: ReactNode;
  identityModes: IdentityModes;
}

export default function Providers({ children, identityModes }: ProvidersProps) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <IdentityModesContext value={identityModes}>
        <OpenFeatureProvider>
          <NavigationGuardProvider>{children}</NavigationGuardProvider>
        </OpenFeatureProvider>
      </IdentityModesContext>
    </QueryClientProvider>
  );
}
