// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorCode, LOCAL_IDENTITY_MODES } from 'shared-types';

import { IdentityModesNotice } from '../IdentityModesNotice';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../../test/resolvePromiseWithProblem';

describe('IdentityModesNotice', () => {
  it('renders nothing once the config has loaded', () => {
    render(
      <TestProviders>
        <IdentityModesNotice />
      </TestProviders>,
    );

    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('offers a retry when the config fails to load, and hides once it loads', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal))
      .mockResolvedValueOnce(resolvePromiseWithData({ authProviders: [], features: {}, modes: LOCAL_IDENTITY_MODES }));
    render(
      <TestProviders apiConfig={null}>
        <IdentityModesNotice />
      </TestProviders>,
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument());
  });
});
