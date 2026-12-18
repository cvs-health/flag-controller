// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EnvironmentKey } from 'shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DuplicateRuleKeyModal } from '../DuplicateRuleKeyModal';
import type { CopyRuleActionState } from '../../../actions/copyRule';
import { ActionStatus } from '../../../typings/common';

const mocks = vi.hoisted(() => ({
  status: 'idle',
  errors: undefined as CopyRuleActionState['errors'],
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((action, initialActionState) => [
    { ...initialActionState, status: mocks.status, errors: mocks.errors },
    (formData: FormData) => action(initialActionState, formData),
  ]),
}));

describe('DuplicateRuleKeyModal', () => {
  const environment = { id: 'production-id', key: EnvironmentKey.Production };
  const existingRule = {
    id: 'rule-id',
    isChanged: false,
    key: 'rule-key',
    summary: {
      conditions: [],
      serveFractional: null,
      serveVariationId: 'variation-id',
    },
  };
  const ruleKey = 'rule-key-copy';

  beforeEach(() => {
    mocks.status = ActionStatus.Idle;
    mocks.errors = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the duplicate key and includes the edited key in the copy form', async () => {
    render(
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        open
        ruleKey={ruleKey}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Duplicate rule key' })).toBeVisible();
    expect(screen.getByText('A rule named "rule-key-copy" already exists in Production')).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: 'Rule key' });
    expect(input).toHaveValue(ruleKey);

    await userEvent.clear(input);
    await userEvent.type(input, 'unique-rule-key');

    expect(Object.fromEntries(new FormData(screen.getByRole<HTMLFormElement>('form')))).toEqual({
      newRuleKey: 'unique-rule-key',
      existingRuleId: existingRule.id,
      toEnvironmentId: environment.id,
    });
  });

  it('shows a validation error when the rule key is empty', async () => {
    render(
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        open
        ruleKey={ruleKey}
      />,
    );

    await userEvent.clear(screen.getByRole('textbox', { name: 'Rule key' }));
    await userEvent.click(screen.getByRole('button', { name: 'Copy rule' }));

    expect(screen.getByText('Rule key is required.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Rule key' })).toBeInvalid();
  });

  it('shows an API field error and clears it when the key is edited', async () => {
    mocks.status = ActionStatus.Error;
    mocks.errors = { fieldErrors: { newRuleKey: ['This value is already in use.'] } };

    render(
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        open
        ruleKey={ruleKey}
      />,
    );

    expect(screen.getByText('This value is already in use.')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Rule key' }), '-unique');

    expect(screen.queryByText('This value is already in use.')).not.toBeInTheDocument();
  });

  it('calls onClose when canceled', async () => {
    const onClose = vi.fn();

    render(
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={onClose}
        onSuccess={vi.fn()}
        open
        ruleKey={ruleKey}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onSuccess after showing the copied state', () => {
    vi.useFakeTimers();
    mocks.status = ActionStatus.Success;
    const onSuccess = vi.fn();

    render(
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onSuccess={onSuccess}
        open
        ruleKey={ruleKey}
      />,
    );

    expect(screen.getByText('Rule copied')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1000));

    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
