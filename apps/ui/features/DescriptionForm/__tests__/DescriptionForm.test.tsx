// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import updateSegmentDetails from '../../../actions/updateSegmentDetails';
import { DescriptionForm } from '../DescriptionForm';
import { patchSegmentUrl } from '../../../api/requests/patchSegment';

describe('DescriptionForm', () => {
  it('should handle the editing of a description', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(resolvePromiseWithData({}));

    render(
      <DescriptionForm
        defaultDescription="description"
        identityField={{ segmentId: 'segment-id' }}
        readOnly={false}
        subjectLabel="Segment"
        action={updateSegmentDetails}
      />,
    );
    const data = {
      segmentId: 'segment-id',
    };

    await userEvent.click(screen.getByLabelText('Edit description'));

    expect(await screen.findByText('Save')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Segment description'), ' 1');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(`${process.env.API_BASE_URL}${patchSegmentUrl(data.segmentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description: 'description 1',
        }),
        headers: {
          'Content-Type': 'application/json',
          cookie: '',
        },
      });
    });
  });

  it('should handle an error when saving a description', async () => {
    vi.spyOn(global, 'fetch').mockImplementationOnce(() => {
      throw new Error('Failed to save changes');
    });

    render(
      <DescriptionForm
        defaultDescription="description"
        identityField={{ segmentId: 'segment-id' }}
        readOnly={false}
        subjectLabel="Segment"
        action={updateSegmentDetails}
      />,
    );

    await userEvent.click(screen.getByLabelText('Edit description'));

    expect(await screen.findByText('Save')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Segment description'), ' 1');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('System error')).toBeInTheDocument();
    expect(await screen.findByText('Something went wrong on our end. Try again in a moment.')).toBeInTheDocument();
    expect(screen.queryByText('Failed to save changes')).not.toBeInTheDocument();
  });
});
