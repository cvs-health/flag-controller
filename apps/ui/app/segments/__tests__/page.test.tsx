// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import '../../../i18n';
import TestProviders from '../../../test/TestProviders';
import resolvePromiseWithData from '../../../test/resolvePromiseWithData';
import Segments from '../page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/segments',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it('lets keyboard users open the segment definition, reach its guide, and dismiss it', async () => {
  vi.spyOn(global, 'fetch').mockResolvedValue(resolvePromiseWithData({ data: [], metadata: { totalRecords: 0 } }));
  const user = userEvent.setup();
  render(<Segments />, { wrapper: TestProviders });

  const trigger = screen.getByRole('button', { name: 'What is a segment?', expanded: false });
  await user.tab();
  expect(trigger).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(trigger).toHaveAccessibleDescription(/A segment is a reusable group of users or contexts/);
  const guide = screen.getByRole('link', { name: 'Learn more about segments (opens in a new tab)' });
  expect(guide).toHaveAttribute(
    'href',
    'https://cvs-health.github.io/flag-controller/docs/concepts/segments#what-is-a-segment',
  );
  await user.tab();
  expect(guide).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).toHaveFocus();
});
