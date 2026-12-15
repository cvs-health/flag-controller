// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode, LOCAL_IDENTITY_MODES, type PublicConfig } from 'shared-types';

import { LoginForm } from '../LoginForm';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../../test/resolvePromiseWithProblem';

const mocks = vi.hoisted(() => ({ social: vi.fn(), sso: vi.fn() }));

vi.mock('better-auth/react', () => ({
  createAuthClient: () => ({ signIn: { social: mocks.social, sso: mocks.sso } }),
}));

const githubConfig: PublicConfig = {
  authProviders: [{ id: 'github', label: 'GitHub', kind: 'social' }],
  features: {},
  modes: LOCAL_IDENTITY_MODES,
};

const redirects = {
  callbackURL: 'http://localhost:3000/flags',
  errorCallbackURL: 'http://localhost:3000/login',
};

describe('LoginForm', () => {
  beforeEach(() => {
    mocks.social.mockReset();
    mocks.sso.mockReset();
  });

  it('signs in with the provider the API reports', async () => {
    render(
      <TestProviders apiConfig={githubConfig}>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitHub' }));

    await waitFor(() => expect(mocks.social).toHaveBeenCalledWith({ provider: 'github', ...redirects }));
  });

  it('does not assume GitHub when the API reports another provider', async () => {
    render(
      <TestProviders
        apiConfig={{ ...githubConfig, authProviders: [{ id: 'gitlab', label: 'GitLab', kind: 'social' }] }}
      >
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitLab' }));

    await waitFor(() => expect(mocks.social).toHaveBeenCalledWith({ provider: 'gitlab', ...redirects }));
  });

  it('starts the OpenID Connect flow for an oidc provider', async () => {
    render(
      <TestProviders
        apiConfig={{ ...githubConfig, authProviders: [{ id: 'corp', label: 'App Registry', kind: 'oidc' }] }}
      >
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with App Registry' }));

    await waitFor(() => expect(mocks.sso).toHaveBeenCalledWith({ providerId: 'corp', ...redirects }));
    expect(mocks.social).not.toHaveBeenCalled();
  });

  it('uses a generic label and still signs in when the API omits the provider label', async () => {
    render(
      <TestProviders apiConfig={{ ...githubConfig, authProviders: [{ id: 'corp', kind: 'oidc' }] }}>
        <LoginForm />
      </TestProviders>,
    );

    // The button reads "Login" while loading too, so wait for it to enable.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Login' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(mocks.sso).toHaveBeenCalledWith({ providerId: 'corp', ...redirects }));
  });

  it('keeps the button disabled until the API has answered', () => {
    vi.spyOn(global, 'fetch').mockReturnValueOnce(new Promise(() => {}));
    render(
      <TestProviders apiConfig={null}>
        <LoginForm />
      </TestProviders>,
    );

    expect(screen.getByRole('button', { name: 'Login' })).toBeDisabled();
  });

  it('shows an error when login fails', async () => {
    mocks.social.mockRejectedValueOnce(new Error('Authentication failed'));
    render(
      <TestProviders apiConfig={githubConfig}>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitHub' }));

    expect(await screen.findByText('There was an error authenticating. Please try again.')).toBeInTheDocument();
  });

  it('uses the config the layout read without fetching it again', () => {
    const fetchSpy = vi.spyOn(global, 'fetch');
    render(
      <TestProviders apiConfig={githubConfig}>
        <LoginForm />
      </TestProviders>,
    );

    expect(screen.getByRole('button', { name: 'Login with GitHub' })).toBeEnabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows an error instead of an empty page when the API cannot be reached', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValueOnce(new TypeError('fetch failed'));
    render(
      <TestProviders apiConfig={null}>
        <LoginForm />
      </TestProviders>,
    );

    expect(await screen.findByText('Sign-in options could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Login' })).toBeDisabled();
  });

  it('recovers when a retry loads the config after a failure', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal))
      .mockResolvedValueOnce(resolvePromiseWithData(githubConfig));
    render(
      <TestProviders apiConfig={null}>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'Login with GitHub' })).toBeEnabled();
    expect(screen.queryByText('Sign-in options could not be loaded.')).not.toBeInTheDocument();
  });

  it.each([
    ['sso_email_domain_not_allowed', 'Your email domain is not allowed to sign in. Use your organization account.'],
    ['sso_claim_not_allowed', 'Your account is not allowed to sign in to this deployment.'],
    [
      'sso_email_not_verified',
      'Your email address is not verified. Verify it with your identity provider, then try again.',
    ],
    ['account not linked', 'An account with your email address already exists. Contact your administrator.'],
    ['account_not_linked', 'An account with your email address already exists. Contact your administrator.'],
    [
      'sso_external_id_missing',
      'Your identity provider did not send an account identifier. Contact your administrator.',
    ],
    [
      'sso_protocol_not_supported',
      'Your identity provider uses a sign-in protocol this deployment does not support. Contact your administrator.',
    ],
    ['IDENTITY_MANAGED', 'Accounts are managed by your identity provider. Contact your administrator.'],
    ['user_deactivated', 'Your account has been deactivated. Contact your administrator.'],
    ['anything_else', 'Sign-in failed. Please try again or contact your administrator.'],
  ])('explains a rejected sign-in with code %s', async (code, message) => {
    render(
      <TestProviders apiConfig={githubConfig}>
        <LoginForm signInError={code} />
      </TestProviders>,
    );

    expect(await screen.findByText('Sign-in rejected')).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });
});
