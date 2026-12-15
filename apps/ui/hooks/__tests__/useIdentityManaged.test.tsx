// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorCode, IDENTITY_MANAGED_DETAILS, IdentityMode, LOCAL_IDENTITY_MODES } from 'shared-types';

import useIdentityManaged, { IDENTITY_MODES_UNKNOWN } from '../useIdentityManaged';
import { IdentityManagedButton } from '../../components/IdentityManagedButton/IdentityManagedButton';
import { IdentityModesNotice } from '../../components/IdentityModesNotice/IdentityModesNotice';
import TestProviders from '../../test/TestProviders';
import resolvePromiseWithData from '../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../test/resolvePromiseWithProblem';

function Probe() {
  const teams = useIdentityManaged('teams');
  const applications = useIdentityManaged('applications');

  return (
    <>
      <IdentityModesNotice />
      <IdentityManagedButton {...teams}>Create team</IdentityManagedButton>
      <IdentityManagedButton {...applications}>Create application</IdentityManagedButton>
    </>
  );
}

describe('useIdentityManaged', () => {
  it('keeps local actions enabled once the config has loaded', () => {
    render(
      <TestProviders>
        <Probe />
      </TestProviders>,
    );

    expect(screen.getByRole('button', { name: 'Create team' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Create application' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('withholds writes while the config is loading', () => {
    vi.spyOn(global, 'fetch').mockReturnValueOnce(new Promise(() => {}));
    render(
      <TestProviders apiConfig={null}>
        <Probe />
      </TestProviders>,
    );

    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create application' })).toBeDisabled();
  });

  it('withholds writes when the config fails to load, then restores the right controls on retry', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(resolvePromiseWithProblem(ErrorCode.Internal))
      .mockResolvedValueOnce(
        resolvePromiseWithData({
          authProviders: [],
          features: {},
          modes: { ...LOCAL_IDENTITY_MODES, teams: IdentityMode.External },
        }),
      );
    render(
      <TestProviders apiConfig={null}>
        <Probe />
      </TestProviders>,
    );

    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create application' })).toBeDisabled();
    expect(screen.getAllByText(IDENTITY_MODES_UNKNOWN)).toHaveLength(2);

    await userEvent.click(retry);

    // Mixed ownership: only teams stay disabled, now with the identity-provider reason.
    expect(await screen.findByRole('button', { name: 'Create application' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    expect(screen.getByText(IDENTITY_MANAGED_DETAILS.teams)).toBeInTheDocument();
    expect(screen.queryByText(IDENTITY_MODES_UNKNOWN)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });
});
