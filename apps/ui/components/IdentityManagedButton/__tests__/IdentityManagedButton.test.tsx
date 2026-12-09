// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { IdentityManagedButton } from '../IdentityManagedButton';

describe('IdentityManagedButton', () => {
  it('renders a plain button when Flag Controller manages the entity', () => {
    render(
      <IdentityManagedButton managed={false} reason="Teams are created in your identity provider">
        Create team
      </IdentityManagedButton>,
    );

    expect(screen.getByRole('button', { name: 'Create team' })).toBeEnabled();
    expect(screen.queryByText('Teams are created in your identity provider')).not.toBeInTheDocument();
  });

  it('disables the button and explains why when the identity provider manages the entity', () => {
    render(
      <IdentityManagedButton managed reason="Teams are created in your identity provider">
        Create team
      </IdentityManagedButton>,
    );

    expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled();
    expect(
      screen.getByRole('group', { name: 'Create team', description: 'Teams are created in your identity provider' }),
    ).toHaveAttribute('tabindex', '0');
  });
});
