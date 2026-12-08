// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import type { MouseEventHandler, ReactNode } from 'react';

import type { ActionStatus } from '../../typings/common';
import { SubmitButton, SubmitButtonVariant } from '../SubmitButton/SubmitButton';
import type { EnvironmentKey } from 'shared-types';
import { environmentLabels } from '../../constants/common';

type PrimaryActionHandler = (data: FormData) => void;

interface CopyRuleModalProps {
  body: ReactNode;
  onClose: () => void;
  onPrimaryAction: PrimaryActionHandler | MouseEventHandler<HTMLButtonElement>;
  onPrimaryActionDone?: () => void;
  onSecondaryAction: () => void;
  open: boolean;
  primaryActionLabel: string;
  primaryActionStatus: ActionStatus;
  primaryActionType?: 'button' | 'submit';
  secondaryActionLabel: string;
  title: string;
  environment: EnvironmentKey;
}

export function CopyRuleModal({
  body,
  onClose,
  onPrimaryAction,
  onPrimaryActionDone,
  onSecondaryAction,
  open,
  primaryActionLabel,
  primaryActionStatus,
  primaryActionType = 'submit',
  secondaryActionLabel,
  title,
  environment,
}: CopyRuleModalProps) {
  const environmentLabel = environmentLabels[environment];

  return (
    <ComposedModal
      aria-label="Copy rule modal"
      id="CopyRuleModal"
      onClose={onClose}
      open={open}
      preventCloseOnClickOutside
      size="sm"
    >
      <ModalHeader title={`Are you sure you want to copy this rule to ${environmentLabel}?`} />
      <ModalBody>
        <p>The rule will appear at the bottom of your {environmentLabel} rule list with -copy appended.</p>
        <p>The rule will not be saved until you press "Save rules"</p>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={onSecondaryAction}>
          {secondaryActionLabel}
        </Button>
        {primaryActionType === 'submit' ? (
          <SubmitButton
            label={primaryActionLabel}
            status={primaryActionStatus}
            onSubmitDone={onPrimaryActionDone}
            variant={SubmitButtonVariant.Full}
            formAction={onPrimaryAction as PrimaryActionHandler}
          />
        ) : (
          <Button type="button" onClick={onPrimaryAction as MouseEventHandler<HTMLButtonElement>}>
            {primaryActionLabel}
          </Button>
        )}
      </ModalFooter>
    </ComposedModal>
  );
}
