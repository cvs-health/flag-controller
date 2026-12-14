// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { createContext, type ReactNode, useContext, useState } from 'react';

import { type AuthClient, createAppAuthClient } from '../lib/auth-client';

const AuthContext = createContext<AuthClient | null>(null);

interface AuthProviderProps {
  baseURL?: string;
  children: ReactNode;
}

export function AuthProvider({ baseURL = 'http://localhost:8080', children }: AuthProviderProps) {
  const [client] = useState(() => createAppAuthClient(baseURL));

  return <AuthContext.Provider value={client}>{children}</AuthContext.Provider>;
}

export function useAuthClient() {
  const client = useContext(AuthContext);

  if (!client) {
    throw new Error('AuthProvider is missing');
  }

  return client;
}
