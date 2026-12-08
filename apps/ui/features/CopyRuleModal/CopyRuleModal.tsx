// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { useActionState } from 'react';

import copyRule, { type CopyRuleActionState } from '../../actions/copyRule';
import type { Environment } from '../../typings/environments';
import { ActionStatus } from '../../typings/common';
import { SubmitButton, SubmitButtonVariant } from '../../components/SubmitButton/SubmitButton';
import { environmentLabels } from '../../constants/common';

type PrimaryActionHandler = (data: FormData) => void;

interface Rule {
  id: string;
  key: string;
  summary: unknown;
}

interface CopyRuleModalProps {
  onClose: () => void;
  onSuccess: () => void;
  open: boolean;
  environment: Environment;
  existingRule: Rule;
}

export function CopyRuleModal({ existingRule, onClose, onSuccess, open, environment }: CopyRuleModalProps) {
  console.log('the rule...', existingRule);
  const initialActionState: CopyRuleActionState = {
    form: {
      newRuleKey: '',
      existingRuleId: existingRule.id,
      toEnvironmentId: environment.id,
    },
    status: ActionStatus.Idle,
  };
  const environmentLabel = environmentLabels[environment.key];
  const [formState, formAction] = useActionState(copyRule, initialActionState);
  // const teamNameInputValidation = useInputValidation({
  //   serverError: formState.errors?.fieldErrors?.teamName,
  //   schema: createTeamSchema.shape.teamName,
  // });

  console.log('formState:', formState);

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
      >
        <ModalHeader title={`Are you sure you want to copy this rule to ${environmentLabel}?`} />
        <ModalBody>
          <p>
            The rule will appear at the bottom of your {environmentLabel} rule list with -copy appended, and will be
            saved to the target environment.
          </p>
          <input type="hidden" name="newRuleKey" readOnly value={`${existingRule.key}-copy`} />
          <input type="hidden" name="toEnvironmentId" readOnly value={environment.id} />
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
