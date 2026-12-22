// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EnvironmentKey } from 'shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CopyRuleModal } from '../CopyRuleModal';
import { ActionStatus } from '../../../typings/common';
import { CopyRuleStep } from '../../../schemas/copyRule';

const mocks = vi.hoisted(() => ({
  status: 'idle',
  step: 'confirmation',
  newRuleKey: '',
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((action, initialActionState) => [
    {
      ...initialActionState,
      status: mocks.status,
      step: mocks.step,
      form: { ...initialActionState.form, newRuleKey: mocks.newRuleKey },
    },
    (formData: FormData) => action(initialActionState, formData),
  ]),
}));

describe('CopyRuleModal', () => {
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
  const variations = [
    {
      createdAt: '',
      deletedAt: null,
      flagId: 'flag-id',
      id: 'variation-id',
      key: 'enabled',
      updatedAt: '',
      value: true,
    },
  ];

  beforeEach(() => {
    mocks.status = ActionStatus.Idle;
    mocks.step = CopyRuleStep.Confirmation;
    mocks.newRuleKey = '';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the rule summary and prepares the copy form', () => {
    render(
      <CopyRuleModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onDuplicateKey={vi.fn()}
        onSuccess={vi.fn()}
        open
        segments={new Map()}
        variations={variations}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Copy rule modal' })).toBeVisible();
    expect(screen.getByText('Are you sure you want to copy this rule to Production?')).toBeInTheDocument();
    expect(screen.getByText(existingRule.key)).toBeInTheDocument();
    expect(screen.getByText('enabled')).toBeInTheDocument();
    expect(screen.queryByText("Unsaved changes won't be copied.")).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes, copy to Production' })).toBeEnabled();
    expect(Object.fromEntries(new FormData(screen.getByRole<HTMLFormElement>('form')))).toEqual({
      newRuleKey: 'rule-key-copy',
      existingRuleId: existingRule.id,
      toEnvironmentId: environment.id,
    });
  });

  it('warns when the rule has unsaved changes', () => {
    render(
      <CopyRuleModal
        environment={environment}
        existingRule={{ ...existingRule, isChanged: true }}
        onClose={vi.fn()}
        onDuplicateKey={vi.fn()}
        onSuccess={vi.fn()}
        open
        segments={new Map()}
        variations={variations}
      />,
    );

    expect(screen.getByText("Unsaved changes won't be copied.")).toBeInTheDocument();
    expect(
      screen.getByText("Only the saved version of this rule will be copied. Your unsaved changes won't be included."),
    ).toBeInTheDocument();
  });

  it('calls onClose when canceled', async () => {
    const onClose = vi.fn();

    render(
      <CopyRuleModal
        environment={environment}
        existingRule={existingRule}
        onClose={onClose}
        onDuplicateKey={vi.fn()}
        onSuccess={vi.fn()}
        open
        segments={new Map()}
        variations={variations}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('reports the duplicate key returned by the action', () => {
    mocks.status = ActionStatus.Error;
    mocks.step = CopyRuleStep.DuplicateKey;
    mocks.newRuleKey = 'rule-key-copy';
    const onDuplicateKey = vi.fn();

    render(
      <CopyRuleModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onDuplicateKey={onDuplicateKey}
        onSuccess={vi.fn()}
        open
        segments={new Map()}
        variations={variations}
      />,
    );

    expect(onDuplicateKey).toHaveBeenCalledExactlyOnceWith('rule-key-copy');
  });

  it('calls onSuccess after showing the copied state', () => {
    vi.useFakeTimers();
    mocks.status = ActionStatus.Success;
    const onSuccess = vi.fn();

    render(
      <CopyRuleModal
        environment={environment}
        existingRule={existingRule}
        onClose={vi.fn()}
        onDuplicateKey={vi.fn()}
        onSuccess={onSuccess}
        open
        segments={new Map()}
        variations={variations}
      />,
    );

    expect(screen.getByText('Rule copied')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1000));

    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
