// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { OverflowMenu, OverflowMenuItem } from '@carbon/react';
import { ArchiveFeatureFlagModal } from '../ArchiveFeatureFlagModal/ArchiveFeatureFlagModal';
import postCopyFeatureFlag from '../../api/requests/postCopyFeatureFlag';

interface FeatureFlagsTableActionsProps {
  applicationId: string;
  featureFlagId: string;
  featureFlagKey: string;
  onArchived?: () => void;
}

export function FeatureFlagsTableActions({
  applicationId,
  featureFlagId,
  featureFlagKey,
  onArchived,
}: FeatureFlagsTableActionsProps) {
  function h() {
    postCopyFeatureFlag({
      targetApplicationId: applicationId,
      existingFeatureFlagId: featureFlagId,
      key: `${featureFlagKey}-copy`,
      description: 'My cool new flag copy',
    });
  }
  return (
    <ArchiveFeatureFlagModal
      applicationId={applicationId}
      featureFlagId={featureFlagId}
      featureFlagKey={featureFlagKey}
      onSuccess={onArchived}
    >
      {(onOpen) => (
        <OverflowMenu iconDescription="Actions" size="md" autoAlign>
          <OverflowMenuItem itemText="Archive flag" onClick={onOpen} />
          <OverflowMenuItem itemText="Duplicate flag" onClick={h} />
        </OverflowMenu>
      )}
    </ArchiveFeatureFlagModal>
  );
}
