// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DetailsHeader } from '../DetailsHeader';

describe('DetailsHeader', () => {
  it('renders the title, owners, description, aside, and actions', () => {
    render(
      <DetailsHeader
        actions={<button type="button">Actions</button>}
        applicationName="application-name"
        aside={<p>Aside content</p>}
        description={<p>Description content</p>}
        label="Segment"
        teamName="team-name"
        title="segment-key"
      />,
    );

    expect(screen.getByText('Segment')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'segment-key' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'team-name' })).toHaveAttribute('href', '/teams/team-name');
    expect(screen.getByRole('link', { name: 'application-name' })).toHaveAttribute(
      'href',
      '/applications/application-name',
    );
    expect(screen.getByText('Description content')).toBeInTheDocument();
    expect(screen.getByText('Aside content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });
});
