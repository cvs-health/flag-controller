// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './DetailsHeader.module.scss';
import { Heading, Stack } from '../Carbon';
import { Labeled, LabeledLabelSize } from '../Labeled/Labeled';

interface DetailsHeaderProps {
  actions?: ReactNode;
  applicationName?: string;
  aside?: ReactNode;
  description: ReactNode;
  label: string;
  teamName?: string;
  title: string;
}

/**
 * Shared header layout for detail pages such as feature flags and segments.
 */
export function DetailsHeader({
  actions = null,
  applicationName,
  aside = null,
  description,
  label,
  teamName,
  title,
}: DetailsHeaderProps) {
  return (
    <Stack gap={7} className={styles.root}>
      <div className={styles.title}>
        <Labeled label={label} labelSize={LabeledLabelSize.Medium}>
          <Heading className={styles.heading}>{title || '-'}</Heading>
        </Labeled>
        {actions && <div>{actions}</div>}
      </div>
      <Stack orientation="horizontal" gap={7} className={styles.details}>
        <Stack gap={8}>
          {teamName && (
            <Labeled label="Team">
              <Link passHref href={`/teams/${teamName}`}>
                {teamName}
              </Link>
            </Labeled>
          )}
          {applicationName && (
            <Labeled label="Application">
              <Link passHref href={`/applications/${applicationName}`}>
                {applicationName}
              </Link>
            </Labeled>
          )}
        </Stack>
        <div className={styles.description}>{description}</div>
        {aside}
      </Stack>
    </Stack>
  );
}
