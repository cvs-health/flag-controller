// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import { Clause, EnvironmentKey, Operator, RuleConditionType, RuleConditionValueType } from 'shared-types';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import RulesList from '../RulesList';
import TestProviders from '../../../test/TestProviders';

describe('RulesList', () => {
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
});
