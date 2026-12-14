// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { EnvironmentTableColumns, SegmentsJoinedWithTargetCounts } from 'shared-types';

import styles from './SegmentDetails.module.scss';
import { DetailsHeader } from '../../components/DetailsHeader/DetailsHeader';
import { FlagsTargetedEnvironmentCount } from '../../components/FlagsTargetedEnvironmentCount/FlagsTargetedEnvironmentCount';
import { Labeled } from '../../components/Labeled/Labeled';
import { SegmentDescription } from '../SegmentDescription/SegmentDescription';
import { Stack } from '../../components/Carbon';
import { environmentLabels } from '../../constants/common';

interface SegmentDetailsProps {
  applicationName?: string;
  description?: string;
  environments?: EnvironmentTableColumns[];
  flagTargetCounts?: SegmentsJoinedWithTargetCounts['flagTargetCounts'];
  readOnly?: boolean;
  segmentId: string;
  segmentKey?: string;
  teamName?: string;
}

export function SegmentDetails({
  applicationName = '-',
  description = '',
  environments = [],
  flagTargetCounts = {},
  readOnly = true,
  segmentId,
  segmentKey = '-',
  teamName = '-',
}: SegmentDetailsProps) {
  return (
    <DetailsHeader
      applicationName={applicationName}
      aside={
        <Labeled label="Flags targeting">
          <Stack gap={4} className={styles.flagsTargeting}>
            {environments.map((environment) => (
              <FlagsTargetedEnvironmentCount
                key={environment.id}
                count={flagTargetCounts[environment.key] ?? 0}
                environment={environmentLabels[environment.key]}
              />
            ))}
          </Stack>
        </Labeled>
      }
      description={<SegmentDescription description={description} readOnly={readOnly} segmentId={segmentId} />}
      label="Segment"
      teamName={teamName}
      title={segmentKey}
    />
  );
}
