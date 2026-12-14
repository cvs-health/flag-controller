// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FeatureFlagEnvironmentsJoined, FeatureFlagType } from 'shared-types';

import { DetailsHeader } from '../../components/DetailsHeader/DetailsHeader';
import { FeatureFlagDescription } from '../FeatureFlagDescription/FeatureFlagDescription';
import { ReadOnlyFeatureFlagEnvironmentActions } from '../../components/ReadOnlyFeatureFlagEnvironmentActions/ReadOnlyFeatureFlagEnvironmentActions';
import { featureFlagTypeLabels } from '../../constants/common';

interface FeatureFlagDetailsProps {
  applicationName?: string;
  archived?: boolean;
  description?: string;
  environments?: FeatureFlagEnvironmentsJoined[];
  featureFlagKey?: string;
  featureFlagId: string;
  featureFlagType?: FeatureFlagType;
  teamName?: string;
}

export function ReadOnlyFeatureFlagDetails({
  applicationName = '',
  archived = false,
  description = '',
  environments = [],
  featureFlagKey = '',
  featureFlagId,
  featureFlagType,
  teamName = '',
}: FeatureFlagDetailsProps) {
  return (
    <DetailsHeader
      applicationName={applicationName}
      aside={<ReadOnlyFeatureFlagEnvironmentActions archived={archived} environments={environments} />}
      description={<FeatureFlagDescription description={description} featureFlagId={featureFlagId} readOnly />}
      label={`Flag - ${featureFlagType ? featureFlagTypeLabels[featureFlagType] : ''}`}
      teamName={teamName}
      title={featureFlagKey}
    />
  );
}
