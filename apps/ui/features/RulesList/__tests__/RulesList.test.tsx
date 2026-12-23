// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import { Clause, EnvironmentKey, Operator, RuleConditionType, RuleConditionValueType } from 'shared-types';
import { ToastContainer } from 'react-toastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import RulesList from '../RulesList';
import TestProviders from '../../../test/TestProviders';
import { ActionStatus } from '../../../typings/common';

const mocks = vi.hoisted(() => ({
  status: 'idle',
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: vi.fn((action, initialActionState) => [
    { ...initialActionState, status: mocks.status },
    (formData: FormData) => action(initialActionState, formData),
  ]),
}));

describe('RulesList', () => {
  afterEach(() => {
    mocks.status = ActionStatus.Idle;
    vi.restoreAllMocks();
  });

  const rule = {
    environmentId: 'environment-id',
    flagId: 'flag-id',
    key: 'rule-key',
    conditions: [
      {
        clause: Clause.If,
        operator: Operator.In,
        values: 'us',
        context: 'user',
        attribute: 'country',
        type: RuleConditionType.Context as const,
        valuesType: RuleConditionValueType.String as const,
      },
    ],
    id: '1',
    orderPosition: 0,
    serveVariationId: 'variation-1',
    serveFractionalId: null,
    serveFractional: null,
  };

  const variation = {
    createdAt: '',
    deletedAt: null,
    flagId: 'flag-id',
    id: 'variation-1',
    key: 'yes',
    updatedAt: '',
    value: true,
  };

  const environment = { id: 'environment-id', key: EnvironmentKey.Development };
  const environments = [environment, { id: 'production-environment-id', key: EnvironmentKey.Production }];

  it('should handle removing a rule', async () => {
    const isRuleChanged = vi.fn().mockReturnValue(false);

    render(
      <TestProviders>
        <RulesList
          defaultVariationId={variation.id}
          environment={environment}
          environments={environments}
          isRuleChanged={isRuleChanged}
          rules={[rule]}
          segments={[]}
          variations={[variation]}
        />
      </TestProviders>,
    );
    expect(screen.queryByText('Cancel removal')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    await userEvent.click(screen.getByText('Delete'));

    expect(screen.getByRole('button', { name: 'Cancel removal' })).toBeInTheDocument();
  });

  it('opens the copy modal from a rule menu', async () => {
    const isRuleChanged = vi.fn().mockReturnValue(false);

    render(
      <TestProviders>
        <RulesList
          defaultVariationId={variation.id}
          environment={environment}
          environments={environments}
          isRuleChanged={isRuleChanged}
          rules={[rule]}
          segments={[]}
          variations={[variation]}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    await userEvent.click(screen.getByText('Copy to Production'));

    expect(isRuleChanged).toHaveBeenCalledWith(rule.id);
    expect(screen.getByText('Are you sure you want to copy this rule to Production?')).toBeInTheDocument();
  });

  it('handles a successful rule copy', async () => {
    const isRuleChanged = vi.fn().mockReturnValue(false);
    mocks.status = ActionStatus.Success;

    render(
      <TestProviders>
        <ToastContainer />
        <RulesList
          defaultVariationId={variation.id}
          environment={environment}
          environments={environments}
          isRuleChanged={isRuleChanged}
          rules={[rule]}
          segments={[]}
          variations={[variation]}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    await userEvent.click(screen.getByText('Copy to Production'));

    expect(await screen.findByText('Rule saved to Production', {}, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Copy rule modal' })).not.toBeInTheDocument());
  });
});
