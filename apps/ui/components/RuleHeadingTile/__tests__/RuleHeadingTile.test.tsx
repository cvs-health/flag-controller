// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RuleHeadingTile from '../RuleHeadingTile';

describe('RuleHeadingTile', () => {
  it('shows error and marked-for-removal notifications', () => {
    render(<RuleHeadingTile heading="rule" label="Rule key" hasErrors markedForRemoval />);

    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(screen.getByText('Rule incomplete.')).toBeInTheDocument();
    expect(screen.getByText('Marked for removal')).toBeInTheDocument();
  });
});
