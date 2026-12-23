// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { ActionableNotification } from '@carbon/react';

import useGetApiConfigQuery from '../../api/queries/useGetApiConfigQuery';

/** Explains why team and application writes are withheld when the identity settings failed to load, and retries. */
export function IdentityModesNotice() {
  const { data, isError, isFetching, refetch } = useGetApiConfigQuery();

  if (data || !isError) {
    return null;
  }

  return (
    <ActionableNotification
      actionButtonLabel={isFetching ? 'Retrying…' : 'Retry'}
      hideCloseButton
      inline
      kind="warning"
      onActionButtonClick={() => refetch()}
      subtitle="Creating and editing teams and applications is unavailable until they load."
      title="Identity settings could not be loaded"
    />
  );
}
