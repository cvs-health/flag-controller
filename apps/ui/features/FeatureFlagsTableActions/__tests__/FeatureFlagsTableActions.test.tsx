// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import { FeatureFlagsTableActions } from '../FeatureFlagsTableActions';

describe('FeatureFlagsTableActions', () => {
  beforeEach(() => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [{ id: 'application-id', name: 'Application' }],
        metadata: { totalRecords: 1 },
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should open the archive modal from the overflow menu', async () => {
    render(
      <TestProviders>
        <FeatureFlagsTableActions
          applicationId="application-id"
          featureFlagId="flag-id"
          featureFlagKey="flag-key"
          onArchiveSuccess={vi.fn()}
          onDuplicateSuccess={vi.fn()}
        />
      </TestProviders>,
    );
    const modal = document.getElementById('archiveFeatureFlag-flag-id');

    expect(modal).not.toHaveClass('is-visible');

    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    await userEvent.click(screen.getByText('Archive flag'));

    expect(modal).toHaveClass('is-visible');
    expect(screen.getByText('"flag-key"')).toBeInTheDocument();
  });

  it('should open the copy modal from the overflow menu', async () => {
    render(
      <TestProviders>
        <FeatureFlagsTableActions
          applicationId="application-id"
          featureFlagId="flag-id"
          featureFlagKey="flag-key"
          onArchiveSuccess={vi.fn()}
          onDuplicateSuccess={vi.fn()}
        />
      </TestProviders>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    await userEvent.click(screen.getByText('Copy flag', { selector: 'div' }));

    expect(screen.getByRole('dialog', { name: 'Copy flag: "flag-key"' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Flag key' })).toHaveValue('flag-key-copy');
    expect(await screen.findByLabelText('Application')).toHaveValue('application-id');
  });
});
