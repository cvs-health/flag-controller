// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { MenuButton } from '@carbon/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureFlagActionsMenu } from '../FeatureFlagActionsMenu';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';

// Mock the dynamic import to return MenuButton directly
vi.mock('next/dynamic', () => ({
  default: () => MenuButton,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

describe('FeatureFlagActionsMenu', () => {
  beforeEach(() => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({ data: [], metadata: { totalRecords: 0 } }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows copy and archive options when clicked', async () => {
    render(
      <TestProviders>
        <FeatureFlagActionsMenu
          applicationId="application-id"
          featureFlagKey="test-flag"
          featureFlagId="feature-flag-id"
          onArchiveSuccess={vi.fn()}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));

    expect(screen.getByRole('menuitem', { name: /Copy flag/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Archive flag/ })).toBeInTheDocument();
  });
});
