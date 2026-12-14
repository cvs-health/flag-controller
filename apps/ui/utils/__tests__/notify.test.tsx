// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { act, render, screen } from '@testing-library/react';
import { ToastContainer } from 'react-toastify';
import { describe, expect, it } from 'vitest';

import notify from '../notify';

describe('notify', () => {
  it('renders a Carbon toast notification in the ToastContainer', async () => {
    render(<ToastContainer />);

    act(() => {
      notify({
        kind: 'success',
        title: 'Flag updated',
        subtitle: 'The flag was saved successfully.',
      });
    });

    expect(await screen.findByText('Flag updated')).toBeInTheDocument();
    expect(screen.getByText('The flag was saved successfully.')).toBeInTheDocument();
  });
});
