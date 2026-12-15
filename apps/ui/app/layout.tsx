// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import '@carbon/charts-react/styles.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';

import './globals.scss';
import Providers from './providers';
import getPathname from '../utils/getPathname';
import validatePublicAuthUrl from '../utils/validatePublicAuthUrl';
import getApiConfig from '../api/requests/getApiConfig';
import getSession from '../api/requests/getSession';
import styles from './layout.module.css';
import { Header } from '../components/Header/Header';
import { ToastContainer } from 'react-toastify';
import { IdentityModesNotice } from '../components/IdentityModesNotice/IdentityModesNotice';

export const metadata: Metadata = {
  title: 'Flag Controller',
  description: 'Feature flags management UI',
  icons: {
    icon: [
      { url: '/favicon-light.svg', media: '(prefers-color-scheme: light)' },
      { url: '/favicon-dark.svg', media: '(prefers-color-scheme: dark)' },
    ],
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  await connection();
  const publicAuthUrl = validatePublicAuthUrl(process.env.PUBLIC_BETTER_AUTH_URL);
  const [pathname, session, apiConfig] = await Promise.all([
    getPathname(),
    getSession(),
    // A failed read leaves ownership unknown: the client retries, and writes stay withheld meanwhile.
    getApiConfig().catch(() => null),
  ]);

  if (!session && pathname !== '/login') {
    redirect('/login');
  }

  return (
    <html lang="en">
      <body>
        <Providers initialApiConfig={apiConfig} publicAuthUrl={publicAuthUrl}>
          <Header authenticated={!!session} />
          <main className={styles.main}>
            {session && <IdentityModesNotice />}
            {children}
            <ToastContainer />
          </main>
        </Providers>
      </body>
    </html>
  );
}
