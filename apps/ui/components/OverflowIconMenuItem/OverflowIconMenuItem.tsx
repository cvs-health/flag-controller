// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import type { CarbonIconType } from '@carbon/icons-react';
import { OverflowMenuItem, type OverflowMenuItemProps } from '@carbon/react';
import classNames from 'classnames';

import styles from './OverflowIconMenuItem.module.scss';

interface OverflowIconMenuItemProps extends OverflowMenuItemProps {
  icon: CarbonIconType;
  itemText: string;
}

export function OverflowIconMenuItem({ icon: Icon, itemText, ...rest }: OverflowIconMenuItemProps) {
  return (
    <OverflowMenuItem
      {...rest}
      className={classNames(rest.className, styles.menuItem)}
      itemText={
        <span className={styles.itemText}>
          <Icon size={16} aria-label={itemText} />
          {itemText}
        </span>
      }
    />
  );
}
