// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import type { ReactNode } from 'react';
import classNames from 'classnames';
import { InlineNotification, Section, Tile } from '@carbon/react';

import styles from './RuleHeadingTile.module.scss';

interface RuleHeadingTileProps {
  actions?: ReactNode;
  hasErrors?: boolean;
  heading: string;
  label: string;
  markedForRemoval?: boolean;
}

export default function RuleHeadingTile({
  actions,
  hasErrors = false,
  heading,
  label,
  markedForRemoval = false,
}: RuleHeadingTileProps) {
  return (
    <Tile className={styles.root}>
      {hasErrors && (
        <InlineNotification
          className={styles.errorNotification}
          hideCloseButton
          kind="error"
          subtitle="Please edit and complete the rule."
          title="Rule incomplete."
        />
      )}
      {markedForRemoval && (
        <InlineNotification
          className={styles.notification}
          hideCloseButton
          kind="warning"
          subtitle={`This rule will be removed after clicking "Save rules". Editing this rule is now disabled.`}
          title="Marked for removal"
        />
      )}
      <Section level={3} className={styles.section}>
        <div>
          <span className={classNames('cds--label', styles.label)}>{label}</span>
          <div className={styles.key}>{heading}</div>
        </div>
        {actions}
      </Section>
    </Tile>
  );
}
