// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CopyFeatureFlagModal } from '../CopyFeatureFlagModal';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import type { CopyFeatureFlagActionState } from '../../../actions/copyFeatureFlag';
import { ActionStatus } from '../../../typings/common';

const mocks = vi.hoisted(() => ({
  status: 'idle',
  errors: undefined as CopyFeatureFlagActionState['errors'],
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((action, initialActionState) => [
    { ...initialActionState, status: mocks.status, errors: mocks.errors },
    (formData: FormData) => action(initialActionState, formData),
  ]),
}));

describe('CopyFeatureFlagModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    mocks.status = ActionStatus.Idle;
    mocks.errors = undefined;
    vi.clearAllMocks();
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [
          { id: 'application-id', name: 'Current application' },
          { id: 'other-application-id', name: 'Other application' },
        ],
        metadata: { totalRecords: 2 },
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the default values and includes edited values in the copy form', async () => {
    render(
      <CopyFeatureFlagModal
        defaultApplicationId="application-id"
        featureFlagId="flag-id"
        featureFlagKey="flag-key"
        onClose={onClose}
        onSuccess={onSuccess}
        open
      />,
      { wrapper: TestProviders },
    );

    expect(screen.getByRole('dialog', { name: 'Copy flag: "flag-key"' })).toBeVisible();
    const keyInput = screen.getByRole('textbox', { name: 'Flag key' });
    expect(keyInput).toHaveValue('flag-key-copy');
    expect(await screen.findByLabelText('Application')).toHaveValue('application-id');

    await userEvent.clear(keyInput);
    await userEvent.type(keyInput, 'unique-flag-key');
    await userEvent.type(screen.getByLabelText('Description'), 'Copied flag');
    await userEvent.selectOptions(screen.getByLabelText('Application'), 'other-application-id');

    expect(Object.fromEntries(new FormData(screen.getByRole<HTMLFormElement>('form')))).toEqual({
      key: 'unique-flag-key',
      description: 'Copied flag',
      featureFlagId: 'flag-id',
      targetApplicationId: 'other-application-id',
    });
  });

  it('calls onClose when canceled', async () => {
    render(
      <CopyFeatureFlagModal
        defaultApplicationId="application-id"
        featureFlagId="flag-id"
        featureFlagKey="flag-key"
        onClose={onClose}
        onSuccess={onSuccess}
        open
      />,
      { wrapper: TestProviders },
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onSuccess after showing the copied state', () => {
    vi.useFakeTimers();
    mocks.status = ActionStatus.Success;

    render(
      <CopyFeatureFlagModal
        defaultApplicationId="application-id"
        featureFlagId="flag-id"
        featureFlagKey="flag-key"
        onClose={onClose}
        onSuccess={onSuccess}
        open
      />,
      { wrapper: TestProviders },
    );

    expect(screen.getByText('Flag copied')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1000));

    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
