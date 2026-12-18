// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FeatureFlagEnvironmentsJoined, FeatureFlagType } from 'shared-types';

import { DetailsHeader } from '../../components/DetailsHeader/DetailsHeader';
import { FeatureFlagActionsMenu } from '../FeatureFlagActionsMenu/FeatureFlagActionsMenu';
import { FeatureFlagDescription } from '../FeatureFlagDescription/FeatureFlagDescription';
import { FeatureFlagEnvironmentActions } from '../FeatureFlagEnvironmentActions/FeatureFlagEnvironmentActions';
import { ReadOnlyFeatureFlagEnvironmentActions } from '../../components/ReadOnlyFeatureFlagEnvironmentActions/ReadOnlyFeatureFlagEnvironmentActions';
import { featureFlagTypeLabels } from '../../constants/common';

interface FeatureFlagDetailsProps {
  applicationId?: string;
  applicationName?: string;
  archived?: boolean;
  description?: string;
  environments?: FeatureFlagEnvironmentsJoined[];
  featureFlagId: string;
  featureFlagKey?: string;
  featureFlagType?: FeatureFlagType;
  teamName?: string;
}

export function FeatureFlagDetails({
  applicationId = '',
  applicationName = '-',
  archived = false,
  description = '',
  environments = [],
  featureFlagId,
  featureFlagKey = '-',
  featureFlagType,
  teamName = '-',
}: FeatureFlagDetailsProps) {
  return (
    <DetailsHeader
      actions={
        !archived ? (
          <FeatureFlagActionsMenu
            applicationId={applicationId}
            featureFlagId={featureFlagId}
            featureFlagKey={featureFlagKey}
          />
        ) : null
      }
      applicationName={applicationName}
      aside={
        archived ? (
          <ReadOnlyFeatureFlagEnvironmentActions archived environments={environments} />
        ) : (
          <FeatureFlagEnvironmentActions environments={environments} />
        )
      }
      description={
        <FeatureFlagDescription description={description} featureFlagId={featureFlagId} readOnly={archived} />
      }
      label={`Flag - ${featureFlagType ? featureFlagTypeLabels[featureFlagType] : ''}`}
      teamName={teamName}
      title={featureFlagKey}
    />
  );
}
