// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { MenuButton } from '@carbon/react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import { ActionStatus } from '../../../typings/common';
import { ApplicationActions } from '../ApplicationActions';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: vi.fn() }),
}));

vi.mock('next/dynamic', () => ({
  default: () => MenuButton,
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((_action, initialState) => [
    { ...initialState, form: { ...initialState.form, key: 'my/key' }, status: ActionStatus.Success },
    vi.fn(),
  ]),
}));

vi.mock('react-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-dom')>()),
  useFormStatus: () => ({ pending: false }),
}));

describe('ApplicationActions', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.push.mockClear();
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [{ id: 'application-id', name: 'my app' }],
        metadata: { totalRecords: 1 },
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['Flag', 'flags'],
    ['Segment', 'segments'],
  ])('navigates to the created %s with encoded path segments', async (label, route) => {
    render(
      <TestProviders>
        <ApplicationActions applicationId="application-id" />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await userEvent.click(screen.getByRole('menuitem', { name: label }));
    await screen.findByRole('option', { name: 'my app' });

    act(() => vi.advanceTimersByTime(1000));
    expect(mocks.push).toHaveBeenCalledWith(`/applications/my%20app/${route}/my%2Fkey`);
  });
});
