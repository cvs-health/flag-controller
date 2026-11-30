// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LoginForm } from '../LoginForm';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock('better-auth/react', () => ({
  createAuthClient: () => ({ signIn: { social: mocks.signIn } }),
}));

const githubConfig = {
  authProviders: [{ id: 'github', label: 'GitHub', kind: 'social' }],
  features: {},
  modes: {},
};

describe('LoginForm', () => {
  beforeEach(() => {
    mocks.signIn.mockReset();
  });

  it('signs in with the provider the API reports', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(githubConfig));
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitHub' }));

    await waitFor(() =>
      expect(mocks.signIn).toHaveBeenCalledWith({
        provider: 'github',
        callbackURL: 'http://localhost:3000/flags',
      }),
    );
  });

  it('does not assume GitHub when the API reports another provider', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      resolvePromiseWithData({
        ...githubConfig,
        authProviders: [{ id: 'gitlab', label: 'GitLab', kind: 'social' }],
      }),
    );
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitLab' }));

    await waitFor(() =>
      expect(mocks.signIn).toHaveBeenCalledWith({
        provider: 'gitlab',
        callbackURL: 'http://localhost:3000/flags',
      }),
    );
  });

  it('uses a generic label and still signs in when the API omits the provider label', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      resolvePromiseWithData({
        ...githubConfig,
        authProviders: [{ id: 'github', kind: 'social' }],
      }),
    );
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    // The button reads "Login" while loading too, so wait for it to enable.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Login' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() =>
      expect(mocks.signIn).toHaveBeenCalledWith({
        provider: 'github',
        callbackURL: 'http://localhost:3000/flags',
      }),
    );
  });

  it('keeps the button disabled until the API has answered', () => {
    vi.spyOn(global, 'fetch').mockReturnValueOnce(new Promise(() => {}));
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    expect(screen.getByRole('button', { name: 'Login' })).toBeDisabled();
  });

  it('shows an error when login fails', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(resolvePromiseWithData(githubConfig));
    mocks.signIn.mockRejectedValueOnce(new Error('Authentication failed'));
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Login with GitHub' }));

    expect(await screen.findByText('There was an error authenticating. Please try again.')).toBeInTheDocument();
  });

  it('shows an error instead of an empty page when the API cannot be reached', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValueOnce(new TypeError('fetch failed'));
    render(
      <TestProviders>
        <LoginForm />
      </TestProviders>,
    );

    expect(
      await screen.findByText('Sign-in options could not be loaded. Please refresh the page.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Login' })).toBeDisabled();
  });
});
