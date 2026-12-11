// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import { EnvironmentKey } from 'shared-types';
import { describe, expect, it } from 'vitest';

import { SegmentDetails } from '../SegmentDetails';

const environments = [
  {
    applicationId: 'application-id',
    createdAt: '2024-01-01T00:00:00.000Z',
    id: 'development-id',
    key: EnvironmentKey.Development,
    updatedAt: '2024-01-01T00:00:00.000Z',
  },
  {
    applicationId: 'application-id',
    createdAt: '2024-01-01T00:00:00.000Z',
    id: 'production-id',
    key: EnvironmentKey.Production,
    updatedAt: '2024-01-01T00:00:00.000Z',
  },
];

describe('SegmentDetails', () => {
  it('renders the segment, its owners, and the flags targeting it per environment', () => {
    render(
      <SegmentDetails
        applicationName="application-name"
        environments={environments}
        flagTargetCounts={[{ count: 2, environmentId: 'development-id' }]}
        segmentId="segment-id"
        segmentKey="segment-key"
        teamName="team-name"
      />,
    );

    expect(screen.getByRole('heading', { name: 'segment-key' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'team-name' })).toHaveAttribute('href', '/teams/team-name');
    expect(screen.getByRole('link', { name: 'application-name' })).toHaveAttribute(
      'href',
      '/applications/application-name',
    );

    expect(screen.getByText('Development')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Production')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
