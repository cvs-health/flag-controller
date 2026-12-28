// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';
import { useState } from 'react';

import { ArchiveFeatureFlagModal } from '../ArchiveFeatureFlagModal/ArchiveFeatureFlagModal';
import { CopyFeatureFlagModal } from '../CopyFeatureFlagModal/CopyFeatureFlagModal';
import { MenuButton, MenuItem } from '../../components/Carbon';

interface FeatureFlagActionsMenuProps {
  applicationId: string;
  featureFlagId: string;
  featureFlagKey: string;
  onArchiveSuccess: () => void;
}
enum FeatureFlagActionsModal {
  Archive = 'Archive',
  Copy = 'Copy',
  None = 'None',
}

export function FeatureFlagActionsMenu({
  applicationId,
  featureFlagId,
  featureFlagKey,
  onArchiveSuccess,
}: FeatureFlagActionsMenuProps) {
  const [modalOpen, setModalOpen] = useState(FeatureFlagActionsModal.None);

  function handleCloseModal() {
    setModalOpen(FeatureFlagActionsModal.None);
  }

  function handleOpenArchiveFeatureFlagModal() {
    setModalOpen(FeatureFlagActionsModal.Archive);
  }

  function handleOpenCopyFeatureFlagModal() {
    setModalOpen(FeatureFlagActionsModal.Copy);
  }

  return (
    <>
      <MenuButton label="Actions" menuAlignment="bottom-end" kind="tertiary">
        <MenuItem label="Copy flag" onClick={handleOpenCopyFeatureFlagModal} />
        <MenuItem label="Archive flag" onClick={handleOpenArchiveFeatureFlagModal} />
      </MenuButton>
      <ArchiveFeatureFlagModal
        applicationId={applicationId}
        featureFlagId={featureFlagId}
        featureFlagKey={featureFlagKey}
        onClose={handleCloseModal}
        onSuccess={onArchiveSuccess}
        open={modalOpen === FeatureFlagActionsModal.Archive}
      />
      <CopyFeatureFlagModal
        defaultApplicationId={applicationId}
        featureFlagId={featureFlagId}
        featureFlagKey={featureFlagKey}
        onClose={handleCloseModal}
        onSuccess={onArchiveSuccess}
        open={modalOpen === FeatureFlagActionsModal.Copy}
      />
    </>
  );
}
