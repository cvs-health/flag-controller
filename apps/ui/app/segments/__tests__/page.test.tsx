// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import Segments from '../page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/segments',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it('shows the segment definition and documentation link in the tooltip', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue(resolvePromiseWithData({ data: [], metadata: { totalRecords: 0 } }));
  render(<Segments />, { wrapper: TestProviders });

  await userEvent.click(screen.getByRole('button', { name: 'What is a segment?' }));
  expect(
    screen.getByText(
      'A segment is a reusable group of users or contexts, defined by shared attributes or an explicit list, that you can target in feature flag rules.',
    ),
  ).toBeInTheDocument();
  const guide = screen.getByRole('link', { name: 'Learn more about segments (opens in a new tab)' });
  expect(guide).toHaveAttribute('href', 'ui.segmentsDocumentationUrl');
});
