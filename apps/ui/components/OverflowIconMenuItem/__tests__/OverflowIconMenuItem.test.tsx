// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import { Add } from '@carbon/icons-react';
import { OverflowMenu } from '@carbon/react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import { OverflowIconMenuItem } from '../OverflowIconMenuItem';

describe('OverflowIconMenuItem', () => {
  it('renders the icon and passes props and clicks to Carbon', async () => {
    const onClick = vi.fn();

    render(
      <OverflowMenu aria-label="Actions">
        <OverflowIconMenuItem icon={Add} itemText="Add item" onClick={onClick} requireTitle title="Add item" />
      </OverflowMenu>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    const item = screen.getByRole('menuitem', { hidden: true });
    expect(within(item).getByLabelText('Add item')).toBeInTheDocument();
    expect(item).toHaveAttribute('title', 'Add item');

    await userEvent.click(item);
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByText('Add item')).not.toBeInTheDocument();
  });
});
