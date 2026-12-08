// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { EnvironmentKey } from 'shared-types';
import type { FeatureFlagRule } from '../../typings/featureFlag';
import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { useActionState } from 'react';

import type { ActionStatus } from '../../typings/common';
import { SubmitButton, SubmitButtonVariant } from '../SubmitButton/SubmitButton';
import { environmentLabels } from '../../constants/common';

type PrimaryActionHandler = (data: FormData) => void;

interface CopyRuleModalProps {
  onClose: () => void;
  onSuccess: () => void;
  open: boolean;
  copyStatus: ActionStatus;
  environment: EnvironmentKey;
  rule: FeatureFlagRule;
}

const initialActionState: CreateTeamActionState = {
  form: {
    teamName: '',
  },
  status: ActionStatus.Idle,
};

export function CopyRuleModal({ rule, onClose, onSuccess, open, environment }: CopyRuleModalProps) {
  const environmentLabel = environmentLabels[environment];
  const [formState, formAction] = useActionState(copyRule, initialActionState);
  // const teamNameInputValidation = useInputValidation({
  //   serverError: formState.errors?.fieldErrors?.teamName,
  //   schema: createTeamSchema.shape.teamName,
  // });

  function handleSubmitDone() {
    onSuccess();
  }

  return (
    <form name="copyRuleModal" action={formAction as PrimaryActionHandler}>
      <ComposedModal
        aria-label="Copy rule modal"
        id="copyRuleModal"
        onClose={onClose}
        open={open}
        preventCloseOnClickOutside
        size="sm"
      >
        <ModalHeader title={`Are you sure you want to copy this rule to ${environmentLabel}?`} />
        <ModalBody>
          <p>
            The rule will appear at the bottom of your {environmentLabel} rule list with -copy appended, and will be
            saved to the target environment.
          </p>
        </ModalBody>
        <ModalFooter>
          <Button kind="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            label={formState.status === ActionStatus.Success ? 'Rule copied' : `Yes, copy to ${environmentLabel}`}
            onSubmitDone={handleSubmitDone}
            status={formState.status}
            variant={SubmitButtonVariant.Full}
          />
        </ModalFooter>
      </ComposedModal>
    </form>
  );
}
