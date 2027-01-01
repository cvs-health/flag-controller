// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { MenuButton } from '@carbon/react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import { ActionStatus } from '../../../typings/common';
import { ApplicationActionsMenu } from '../ApplicationActionsMenu';

// Mock the dynamic import to return MenuButton directly
vi.mock('next/dynamic', () => ({
  default: () => MenuButton,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((_action, initialState) => [
    { ...initialState, form: { ...initialState.form, key: 'test-key' }, status: ActionStatus.Success },
    vi.fn(),
  ]),
}));

vi.mock('react-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-dom')>()),
  useFormStatus: () => ({ pending: false }),
}));

describe('ApplicationActionsMenu', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles successful feature flag creation', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [{ id: 'application-id', name: 'test-app' }],
        metadata: { totalRecords: 1 },
      }),
    );
    const onCreateFeatureFlagSuccess = vi.fn();
    const onCreateSegmentSuccess = vi.fn();

    render(
      <TestProviders>
        <ApplicationActionsMenu
          applicationId="application-id"
          onCreateFeatureFlagSuccess={onCreateFeatureFlagSuccess}
          onCreateSegmentSuccess={onCreateSegmentSuccess}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Flag' }));

    expect(screen.getByRole('heading', { name: 'Create Flag' })).toBeInTheDocument();

    await screen.findByRole('option', { name: 'test-app' });

    act(() => vi.advanceTimersByTime(1000));
    expect(onCreateFeatureFlagSuccess).toHaveBeenCalledWith('test-app', 'test-key');
  });

  it('handles successful segment creation', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [{ id: 'application-id', name: 'test-app' }],
        metadata: { totalRecords: 1 },
      }),
    );
    const onCreateFeatureFlagSuccess = vi.fn();
    const onCreateSegmentSuccess = vi.fn();

    render(
      <TestProviders>
        <ApplicationActionsMenu
          applicationId="application-id"
          onCreateFeatureFlagSuccess={onCreateFeatureFlagSuccess}
          onCreateSegmentSuccess={onCreateSegmentSuccess}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Segment' }));

    expect(screen.getByRole('heading', { name: 'Create Segment' })).toBeInTheDocument();

    await screen.findByRole('option', { name: 'test-app' });

    act(() => vi.advanceTimersByTime(1000));
    expect(onCreateSegmentSuccess).toHaveBeenCalledWith('test-app', 'test-key');
  });
});
