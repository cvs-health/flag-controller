// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import classNames from 'classnames';
import { Delete, Edit, Copy } from '@carbon/icons-react';
import { InlineNotification, OverflowMenu, Section, Tile } from '@carbon/react';

import { OverflowIconMenuItem } from '../OverflowIconMenuItem/OverflowIconMenuItem';
import styles from './RuleHeadingTile.module.scss';

interface RuleHeadingTileProps {
  hasErrors?: boolean;
  heading: string;
  label: string;
  markedForRemoval?: boolean;
  onCopy?: () => void;
  onEdit?: () => void;
  onRemove?: () => void;
}

export default function RuleHeadingTile({
  hasErrors = false,
  heading,
  label,
  markedForRemoval = false,
  onCopy,
  onEdit,
  onRemove,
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
        <OverflowMenu menuOptionsClass={styles.menuOptions}>
          {onEdit && <OverflowIconMenuItem disabled={markedForRemoval} icon={Edit} itemText="Edit" onClick={onEdit} />}
          {onCopy && (
            <OverflowIconMenuItem
              disabled={markedForRemoval}
              icon={Copy}
              itemText="Copy to Production"
              onClick={onCopy}
            />
          )}
          {onRemove && (
            <OverflowIconMenuItem disabled={markedForRemoval} icon={Delete} itemText="Delete" onClick={onRemove} />
          )}
        </OverflowMenu>
      </Section>
    </Tile>
  );
}
