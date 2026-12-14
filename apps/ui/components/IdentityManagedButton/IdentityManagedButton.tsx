// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { type ComponentProps, useId } from 'react';

import { Button, Tooltip } from '../Carbon';
import styles from './IdentityManagedButton.module.scss';

interface IdentityManagedButtonProps extends ComponentProps<typeof Button> {
  /** Whether the identity provider owns what this button writes. */
  managed: boolean;
  /** Where the action happens instead, shown in a tooltip while the button is disabled. */
  reason: string;
}

/** A button that is disabled, with a tooltip saying why, when the identity provider owns what it writes. */
export function IdentityManagedButton({ managed, reason, ...props }: IdentityManagedButtonProps) {
  const id = useId();

  if (!managed) {
    return <Button {...props} />;
  }

  return (
    <Tooltip align="bottom" autoAlign description={reason}>
      {/* A disabled button can't take focus, so the wrapper does, to show the tooltip from the keyboard. */}
      {/* Named by the button and described by the reason, so a screen reader announces both. */}
      {/* biome-ignore lint/a11y/useSemanticElements: not a form group */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the focus only reveals the tooltip */}
      <div aria-labelledby={id} className={styles.root} role="group" tabIndex={0}>
        <Button {...props} id={id} disabled />
      </div>
    </Tooltip>
  );
}
