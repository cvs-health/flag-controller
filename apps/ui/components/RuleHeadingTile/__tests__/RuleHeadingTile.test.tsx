// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import RuleHeadingTile from '../RuleHeadingTile';

describe('RuleHeadingTile', () => {
  it('calls the selected menu action', async () => {
    const onCopy = vi.fn();
    const user = userEvent.setup();
    render(<RuleHeadingTile heading="rule" label="Rule key" onCopy={onCopy} />);

    await user.click(screen.getByRole('button', { name: 'Options' }));
    await user.click(screen.getByText('Copy to Production'));
    expect(onCopy).toHaveBeenCalledOnce();
  });

  it('disables all menu actions when marked for removal', async () => {
    const user = userEvent.setup();
    render(<RuleHeadingTile heading="rule" label="Rule key" markedForRemoval />);

    await user.click(screen.getByRole('button', { name: 'Options' }));
    for (const label of ['Edit', 'Copy to Production', 'Delete']) {
      expect(screen.getByText(label).closest('button')).toBeDisabled();
    }
  });
});
