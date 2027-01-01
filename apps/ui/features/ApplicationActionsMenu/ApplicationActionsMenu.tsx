// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';
import { useState } from 'react';

import { MenuButton, MenuItem } from '../../components/Carbon';
import { CreateFeatureFlagModal } from '../CreateFeatureFlagModal/CreateFeatureFlagModal';
import { CreateSegmentModal } from '../CreateSegmentModal/CreateSegmentModal';

interface ApplicationActionsMenuProps {
  applicationId: string;
  onCreateFeatureFlagSuccess: (applicationName: string, featureFlagKey: string) => void;
  onCreateSegmentSuccess: (applicationName: string, segmentKey: string) => void;
}
enum ApplicationActionsModal {
  CreateFeatureFlag = 'CreateFeatureFlag',
  CreateSegment = 'CreateSegment',
  None = 'None',
}

export function ApplicationActionsMenu({
  applicationId,
  onCreateFeatureFlagSuccess,
  onCreateSegmentSuccess,
}: ApplicationActionsMenuProps) {
  const [modalOpen, setModalOpen] = useState(ApplicationActionsModal.None);

  function handleCloseModal() {
    setModalOpen(ApplicationActionsModal.None);
  }

  function handleOpenCreateFeatureFlagModal() {
    setModalOpen(ApplicationActionsModal.CreateFeatureFlag);
  }

  function handleOpenCreateSegmentModal() {
    setModalOpen(ApplicationActionsModal.CreateSegment);
  }

  return (
    <>
      <MenuButton label="Create" menuAlignment="bottom-end" kind="primary">
        <MenuItem label="Flag" onClick={handleOpenCreateFeatureFlagModal} />
        <MenuItem label="Segment" onClick={handleOpenCreateSegmentModal} />
      </MenuButton>
      <CreateFeatureFlagModal
        onClose={handleCloseModal}
        open={modalOpen === ApplicationActionsModal.CreateFeatureFlag}
        onSuccess={onCreateFeatureFlagSuccess}
        defaultApplicationId={applicationId}
      />
      <CreateSegmentModal
        onClose={handleCloseModal}
        open={modalOpen === ApplicationActionsModal.CreateSegment}
        defaultApplicationId={applicationId}
        onSuccess={onCreateSegmentSuccess}
      />
    </>
  );
}
