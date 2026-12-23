// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { NavigationGuardProvider } from 'next-navigation-guard';
import { OpenFeatureProvider } from '@openfeature/react-sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import type { PublicConfig } from 'shared-types';

import '../i18n';
import { getApiConfigQueryKey } from '../api/queries/useGetApiConfigQuery';
import { AuthProvider } from '../providers/AuthProvider';

interface ProvidersProps {
  children: ReactNode;
  /** The layout's server read of the config, or null when it failed and the client must fetch it. */
  initialApiConfig: PublicConfig | null;
  publicAuthUrl: string;
}

export default function Providers({ children, initialApiConfig, publicAuthUrl }: ProvidersProps) {
  const [queryClient] = useState(() => {
    const client = new QueryClient();
    if (initialApiConfig) {
      client.setQueryData([getApiConfigQueryKey], initialApiConfig);
    }
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <OpenFeatureProvider>
        <AuthProvider baseURL={publicAuthUrl}>
          <NavigationGuardProvider>{children}</NavigationGuardProvider>
        </AuthProvider>
      </OpenFeatureProvider>
    </QueryClientProvider>
  );
}
