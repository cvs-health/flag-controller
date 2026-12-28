// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { NavigationGuardProvider } from 'next-navigation-guard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type JsonValue, OpenFeatureTestProvider } from '@openfeature/react-sdk';
import { type ReactNode, useState } from 'react';
import { type IdentityModes, LOCAL_IDENTITY_MODES, type PublicConfig } from 'shared-types';

import { AuthProvider } from '../providers/AuthProvider';
import { getApiConfigQueryKey } from '../api/queries/useGetApiConfigQuery';

interface ProvidersProps {
  /** The config the layout read on the server, or null when that read failed. Defaults to no providers. */
  apiConfig?: PublicConfig | null;
  children: ReactNode;
  featureFlags?: Record<string, JsonValue>;
  /** Overrides the identity modes in the default config, which are all local otherwise. */
  identityModes?: Partial<IdentityModes>;
}

function TestProviders({ children, apiConfig, featureFlags = {}, identityModes }: ProvidersProps) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    const config =
      apiConfig === undefined
        ? { authProviders: [], features: {}, modes: { ...LOCAL_IDENTITY_MODES, ...identityModes } }
        : apiConfig;
    if (config) {
      client.setQueryData([getApiConfigQueryKey], config);
    }
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <OpenFeatureTestProvider flagValueMap={featureFlags}>
        <AuthProvider>
          <NavigationGuardProvider>{children}</NavigationGuardProvider>
        </AuthProvider>
      </OpenFeatureTestProvider>
    </QueryClientProvider>
  );
}

export default TestProviders;
