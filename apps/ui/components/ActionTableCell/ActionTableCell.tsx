// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { OverflowMenu, OverflowMenuItem, type OverflowMenuItemProps, TableCell } from '@carbon/react';
import type { CarbonIconType } from '@carbon/icons-react';

import { OverflowIconMenuItem } from '../OverflowIconMenuItem/OverflowIconMenuItem';
import styles from './ActionTableCell.module.scss';

interface ActionTableCellItem extends Omit<OverflowMenuItemProps, 'onClick'> {
  icon?: CarbonIconType;
  label: string;
  onClick?: (rowId: string) => void;
}

interface ActionTableCellProps {
  rowId: string;
  items: ActionTableCellItem[];
}

export function ActionTableCell({ rowId, items }: ActionTableCellProps) {
  function handleMenuItemClick(onClick: ActionTableCellItem['onClick']) {
    if (onClick) {
      return () => onClick(rowId);
    }
  }

  return (
    <TableCell>
      <OverflowMenu aria-label="Actions" size="md" autoAlign menuOptionsClass={styles.menu}>
        {items.map(({ icon: Icon, label, ...rest }) =>
          Icon ? (
            <OverflowIconMenuItem
              {...rest}
              icon={Icon}
              itemText={label}
              key={`${rowId}-action-${label}`}
              onClick={handleMenuItemClick(rest.onClick)}
            />
          ) : (
            <OverflowMenuItem
              {...rest}
              className={styles.menuItem}
              itemText={label}
              key={`${rowId}-action-${label}`}
              onClick={handleMenuItemClick(rest.onClick)}
            />
          ),
        )}
      </OverflowMenu>
    </TableCell>
  );
}
