// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { EnvironmentTableColumns, SegmentFlagTargetCount } from 'shared-types';
import Link from 'next/link';

import styles from './SegmentDetails.module.scss';
import { SegmentDescription } from '../SegmentDescription/SegmentDescription';
import { FlagsTargetedEnvironmentCount } from '../../components/FlagsTargetedEnvironmentCount/FlagsTargetedEnvironmentCount';
import { Heading, Stack } from '../../components/Carbon';
import { Labeled, LabeledLabelSize } from '../../components/Labeled/Labeled';
import { environmentLabels } from '../../constants/common';

interface SegmentDetailsProps {
  applicationName?: string;
  description?: string;
  environments?: EnvironmentTableColumns[];
  flagTargetCounts?: SegmentFlagTargetCount[];
  readOnly?: boolean;
  segmentId: string;
  segmentKey?: string;
  teamName?: string;
}

export function SegmentDetails({
  applicationName = '-',
  description = '',
  environments = [],
  flagTargetCounts = [],
  readOnly = true,
  segmentId,
  segmentKey = '-',
  teamName = '-',
}: SegmentDetailsProps) {
  const countsByEnvironmentId = new Map(flagTargetCounts.map(({ environmentId, count }) => [environmentId, count]));

  return (
    <Stack gap={7} className={styles.details}>
      <Labeled label="Segment" labelSize={LabeledLabelSize.Medium}>
        <Heading className={styles.heading}>{segmentKey || '-'}</Heading>
      </Labeled>
      <Stack orientation="horizontal" gap={7}>
        <Stack gap={8} className={styles.divided}>
          <Labeled label="Team">
            <Link passHref href={`/teams/${teamName}`}>
              {teamName}
            </Link>
          </Labeled>
          <Labeled label="Application">
            <Link passHref href={`/applications/${applicationName}`}>
              {applicationName}
            </Link>
          </Labeled>
        </Stack>
        <SegmentDescription
          className={styles.divided}
          description={description}
          readOnly={readOnly}
          segmentId={segmentId}
        />
        <Labeled label="Flags targeting">
          <Stack gap={4} className={styles.flagsTargeting}>
            {environments.map((environment) => (
              <FlagsTargetedEnvironmentCount
                key={environment.id}
                count={countsByEnvironmentId.get(environment.id) ?? 0}
                environment={environmentLabels[environment.key]}
              />
            ))}
          </Stack>
        </Labeled>
      </Stack>
    </Stack>
  );
}
