// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { fireEvent, render, screen } from '@testing-library/react';
import { ActionType, EnvironmentKey, SubjectType } from 'shared-types';
import { describe, expect, it, vi } from 'vitest';
import { ChangeDetailsModal } from '../ChangeDetailsModal';

describe('ChangeDetailsModal', () => {
  const baseAuditEntry = {
    id: 'entry-id',
    action: ActionType.Edit,
    actor: { email: 'test@example.com', id: '1' },
    application: {
      name: 'app',
      id: 'application-id',
    },
    createdAt: '2024-01-01',
    environment: { key: EnvironmentKey.Development, id: 'environment-id' },
    subject: {
      id: 'flag-id',
      key: 'flag',
      type: SubjectType.FeatureFlag,
    },
    oldData: { foo: 'bar' },
    newData: { foo: 'baz' },
  };

  it('handles close', () => {
    const onClose = vi.fn();

    render(<ChangeDetailsModal auditEntry={baseAuditEntry} open onClose={onClose} />);

    expect(screen.getByRole('heading', { name: 'Change details' })).toBeInTheDocument();

    const [, closeButton] = screen.getAllByRole('button', { name: 'Close' });

    if (closeButton) {
      fireEvent.click(closeButton);
    }

    expect(onClose).toHaveBeenCalled();
  });

  it('shows a synced application moving to another team, and the sync as its actor', () => {
    const auditEntry = {
      ...baseAuditEntry,
      actor: { email: '', id: 'system:sync:registry' },
      environment: null,
      subject: { id: 'application-id', key: 'checkout', type: SubjectType.Application },
      oldData: { name: 'checkout', teamId: 'team-1', teamName: 'storefront', description: 'Checkout' },
      newData: { name: 'checkout', teamId: 'team-2', teamName: 'payments', description: 'Checkout' },
    };

    render(<ChangeDetailsModal auditEntry={auditEntry} open onClose={vi.fn()} />);

    expect(screen.getByText('system:sync:registry')).toBeInTheDocument();
    expect(screen.getByText(/^Team from/)).toHaveTextContent('Team from "storefront" to "payments"');
    expect(screen.queryByText(/^Description from/)).not.toBeInTheDocument();
  });
});
