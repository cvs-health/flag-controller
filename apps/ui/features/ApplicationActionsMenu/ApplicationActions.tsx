// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useRouter } from 'next/navigation';

import { ApplicationActionsMenu } from './ApplicationActionsMenu';

interface ApplicationActionsProps {
  applicationId: string;
}

export function ApplicationActions({ applicationId }: ApplicationActionsProps) {
  const router = useRouter();

  function handleCreateFeatureFlagSuccess(applicationName: string, key: string) {
    router.push(`/applications/${encodeURIComponent(applicationName)}/flags/${encodeURIComponent(key)}`);
  }

  function handleCreateSegmentSuccess(applicationName: string, key: string) {
    router.push(`/applications/${encodeURIComponent(applicationName)}/segments/${encodeURIComponent(key)}`);
  }

  return (
    <ApplicationActionsMenu
      applicationId={applicationId}
      onCreateFeatureFlagSuccess={handleCreateFeatureFlagSuccess}
      onCreateSegmentSuccess={handleCreateSegmentSuccess}
    />
  );
}
