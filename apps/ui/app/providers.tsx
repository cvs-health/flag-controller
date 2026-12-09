// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { NavigationGuardProvider } from 'next-navigation-guard';
import { OpenFeatureProvider } from '@openfeature/react-sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import type { IdentityModes } from 'shared-types';

import '../i18n';
import { AuthProvider } from '../providers/AuthProvider';
import { IdentityModesProvider } from '../providers/IdentityModesProvider';

interface ProvidersProps {
  children: ReactNode;
  identityModes: IdentityModes;
  publicAuthUrl: string;
}

export default function Providers({ children, identityModes, publicAuthUrl }: ProvidersProps) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <IdentityModesProvider modes={identityModes}>
        <OpenFeatureProvider>
          <AuthProvider baseURL={publicAuthUrl}>
            <NavigationGuardProvider>{children}</NavigationGuardProvider>
          </AuthProvider>
        </OpenFeatureProvider>
      </IdentityModesProvider>
    </QueryClientProvider>
  );
}
