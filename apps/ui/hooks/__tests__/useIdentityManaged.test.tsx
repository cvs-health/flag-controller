// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IDENTITY_MANAGED_DETAILS, IdentityMode, type IdentityModes } from 'shared-types';

import useIdentityManaged, { IDENTITY_MODES_UNKNOWN } from '../useIdentityManaged';
import TestProviders from '../../test/TestProviders';

function wrapper(props: { apiConfig?: null; identityModes?: Partial<IdentityModes> } = {}) {
  return ({ children }: { children: ReactNode }) => <TestProviders {...props}>{children}</TestProviders>;
}

describe('useIdentityManaged', () => {
  it('is not managed when the entity is local', () => {
    const { result } = renderHook(() => useIdentityManaged('teams'), { wrapper: wrapper() });

    expect(result.current).toEqual({ managed: false, reason: IDENTITY_MANAGED_DETAILS.teams });
  });

  it('is managed when the entity is external', () => {
    const { result } = renderHook(() => useIdentityManaged('teams'), {
      wrapper: wrapper({ identityModes: { teams: IdentityMode.External } }),
    });

    expect(result.current).toEqual({ managed: true, reason: IDENTITY_MANAGED_DETAILS.teams });
  });

  it('is managed while the config has not loaded', () => {
    vi.spyOn(global, 'fetch').mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useIdentityManaged('teams'), { wrapper: wrapper({ apiConfig: null }) });

    expect(result.current).toEqual({ managed: true, reason: IDENTITY_MODES_UNKNOWN });
  });
});
