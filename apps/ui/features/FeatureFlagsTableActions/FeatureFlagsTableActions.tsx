// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';
import { useState } from 'react';
import { OverflowMenu, OverflowMenuItem } from '@carbon/react';

import { ArchiveFeatureFlagModal } from '../ArchiveFeatureFlagModal/ArchiveFeatureFlagModal';
import { CopyFeatureFlagModal } from '../CopyFeatureFlagModal/CopyFeatureFlagModal';

interface FeatureFlagsTableActionsProps {
  applicationId: string;
  featureFlagId: string;
  featureFlagKey: string;
  onArchiveSuccess: () => void;
  onDuplicateSuccess: () => void;
}
enum FeatureFlagsTableActionsModal {
  Archive = 'Archive',
  Copy = 'Copy',
  None = 'None',
}

export function FeatureFlagsTableActions({
  applicationId,
  featureFlagId,
  featureFlagKey,
  onArchiveSuccess,
  onDuplicateSuccess,
}: FeatureFlagsTableActionsProps) {
  const [modalOpen, setModalOpen] = useState(FeatureFlagsTableActionsModal.None);

  function handleCloseModal() {
    setModalOpen(FeatureFlagsTableActionsModal.None);
  }

  function handleOpenArchiveFeatureFlagModal() {
    setModalOpen(FeatureFlagsTableActionsModal.Archive);
  }

  function handleOpenCopyFeatureFlagModal() {
    setModalOpen(FeatureFlagsTableActionsModal.Copy);
  }

  return (
    <>
      <OverflowMenu iconDescription="Actions" size="md" autoAlign>
        <OverflowMenuItem itemText="Copy flag" onClick={handleOpenCopyFeatureFlagModal} />
        <OverflowMenuItem itemText="Archive flag" onClick={handleOpenArchiveFeatureFlagModal} />
      </OverflowMenu>
      <ArchiveFeatureFlagModal
        applicationId={applicationId}
        featureFlagId={featureFlagId}
        featureFlagKey={featureFlagKey}
        onClose={handleCloseModal}
        onSuccess={onArchiveSuccess}
        open={modalOpen === FeatureFlagsTableActionsModal.Archive}
      />
      <CopyFeatureFlagModal
        defaultApplicationId={applicationId}
        featureFlagId={featureFlagId}
        featureFlagKey={featureFlagKey}
        onClose={handleCloseModal}
        onSuccess={onDuplicateSuccess}
        open={modalOpen === FeatureFlagsTableActionsModal.Copy}
      />
    </>
  );
}
