// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode, IDENTITY_MANAGED_DETAILS } from 'shared-types';

import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../../test/resolvePromiseWithProblem';
import { TeamsTable } from '../TeamsTable';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  usePathname: () => '/teams',
  useSearchParams: () => mocks.searchParams,
}));

describe('TeamsTable', () => {
  afterEach(() => {
    mocks.searchParams = new URLSearchParams();
  });

  it('should render entries', async () => {
    const application = {
      id: '2',
      name: 'applicationname',
    };
    const team = {
      id: '1',
      name: 'teamname',
      applications: [application],
    };
    vi.spyOn(global, 'fetch').mockResolvedValueOnce(
      resolvePromiseWithData({ data: [team], metadata: { totalRecords: 1 } }),
    );
    render(
      <TestProviders>
        <TeamsTable />
      </TestProviders>,
    );

    expect(await screen.findByRole('link', { name: application.name })).toHaveAttribute(
      'href',
      `/applications/${application.name}`,
    );
    expect(await screen.findByRole('link', { name: team.name })).toHaveAttribute('href', `/teams/${team.name}`);
  });

  it('should show empty state when no teams exist when fetching the teams', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(resolvePromiseWithData({ data: [], metadata: { totalRecords: 0 } }));
    render(
      <TestProviders>
        <TeamsTable />
      </TestProviders>,
    );

    expect(await screen.findByText('There are no teams assigned to you yet')).toBeInTheDocument();
  });

  it('disables create and remove when the identity provider manages teams', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithData({
        data: [{ id: 'b7Rt3Wz8YcD1', name: 'payments-platform', applications: [] }],
        metadata: { totalRecords: 1 },
      }),
    );
    render(
      <TestProviders identityModes={{ teams: 'external' }}>
        <TeamsTable />
      </TestProviders>,
    );

    expect(await screen.findByText('payments-platform')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    expect(screen.getByText(IDENTITY_MANAGED_DETAILS.teams)).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('row', { name: 'payments-platform' })).getByRole('button'));
    expect(screen.getByText('Remove team').closest('button')).toBeDisabled();
  });

  it('still lists teams but disables create and remove when the identity settings fail to load', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('api/config')
        ? resolvePromiseWithProblem(ErrorCode.Internal)
        : resolvePromiseWithData({
            data: [{ id: 'b7Rt3Wz8YcD1', name: 'payments-platform', applications: [] }],
            metadata: { totalRecords: 1 },
          }),
    );
    render(
      <TestProviders apiConfig={null}>
        <TeamsTable />
      </TestProviders>,
    );

    expect(await screen.findByText('payments-platform')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    await userEvent.click(within(screen.getByRole('row', { name: 'payments-platform' })).getByRole('button'));
    expect(screen.getByText('Remove team').closest('button')).toBeDisabled();
  });
});
