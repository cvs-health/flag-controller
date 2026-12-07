// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AuthProvider } from '../../../providers/AuthProvider';
import { HeaderMenu } from '../HeaderMenu';

const mocks = vi.hoisted(() => ({ signOut: vi.fn() }));

vi.mock('better-auth/react', () => ({
  createAuthClient: () => ({ signOut: mocks.signOut }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('HeaderMenu', () => {
  it('handles menu items', async () => {
    const open = vi.spyOn(window, 'open');

    render(
      <AuthProvider>
        <HeaderMenu />
      </AuthProvider>,
    );

    await userEvent.click(screen.getByLabelText('Header menu'));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Support channel' }));

    await waitFor(() => {
      expect(open).toHaveBeenCalledExactlyOnceWith('login.supportUrl', '_blank');
    });

    await userEvent.click(screen.getByRole('menuitem', { name: 'ui.documentationLabel' }));

    await waitFor(() => {
      expect(open).toHaveBeenCalledTimes(2);
      expect(open).toHaveBeenCalledWith('ui.documentationUrl', '_blank');
    });

    await userEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalledOnce();
    });
  });
});
