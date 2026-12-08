// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { cloneElement, type ReactElement, useId } from 'react';

import { Tooltip } from '../Carbon';
import styles from './IdentityManagedTooltip.module.scss';

interface IdentityManagedTooltipProps {
  children: ReactElement<{ id?: string }>;
  label: string;
  managed: boolean;
}

/** Explains why a control the identity provider owns is disabled. The caller disables the control. */
export function IdentityManagedTooltip({ children, label, managed }: IdentityManagedTooltipProps) {
  const controlId = useId();

  if (!managed) {
    return children;
  }

  return (
    <Tooltip align="bottom" description={label}>
      {/* A disabled button can't take focus, so the wrapper does, to show the tooltip from the keyboard. */}
      {/* Named by the control and described by the reason, so a screen reader announces both. */}
      {/* biome-ignore lint/a11y/useSemanticElements: not a form group */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the focus only reveals the tooltip */}
      <div aria-labelledby={controlId} className={styles.root} role="group" tabIndex={0}>
        {cloneElement(children, { id: controlId })}
      </div>
    </Tooltip>
  );
}
