// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader, Stack, TextInput } from '@carbon/react';
import { type SubmitEvent, useActionState } from 'react';

import copyRule, { type CopyRuleActionState } from '../../actions/copyRule';
import type { Environment } from '../../typings/environments';
import type { RuleToCopy } from '../CopyRuleModal/CopyRuleModal';
import useInputValidation from '../../hooks/useInputValidation';
import { ActionStatus } from '../../typings/common';
import { SubmitButton, SubmitButtonVariant } from '../../components/SubmitButton/SubmitButton';
import { copyRuleSchema } from '../../schemas/copyRule';
import { environmentLabels, lowercaseKebabCasePattern } from '../../constants/common';

interface DuplicateRuleKeyModalProps {
  environment: Environment;
  existingRule: RuleToCopy;
  onClose: () => void;
  onSuccess: () => void;
  open: boolean;
  ruleKey: string;
}

export function DuplicateRuleKeyModal({
  environment,
  onClose,
  onSuccess,
  open,
  ruleKey,
  existingRule,
}: DuplicateRuleKeyModalProps) {
  const initialActionState: CopyRuleActionState = {
    form: {
      newRuleKey: ruleKey,
      existingRuleId: existingRule.id,
      toEnvironmentId: environment.id,
    },
    status: ActionStatus.Idle,
  };
  const environmentLabel = environmentLabels[environment.key];
  const [formState, formAction] = useActionState(copyRule, initialActionState);
  const newRuleKeyInputValidation = useInputValidation({
    schema: copyRuleSchema.shape.newRuleKey,
    serverError: formState.errors?.fieldErrors?.newRuleKey,
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.stopPropagation();
  }

  return (
    <form name="duplicateRuleKeyModal" action={formAction} onSubmit={handleSubmit}>
      <ComposedModal
        aria-label="Duplicate rule key"
        id="duplicateRuleKeyModal"
        onClose={onClose}
        open={open}
        preventCloseOnClickOutside
      >
        <ModalHeader title={`A rule named "${ruleKey}" already exists in ${environmentLabel}`} />
        <ModalBody>
          <p>Rule keys must be unique within an environment. Enter a new key for the rule.</p>
          <Stack gap={5}>
            <TextInput
              defaultValue={formState.form.newRuleKey}
              data-modal-primary-focus
              helperText="Rule keys must be unique. Format should follow a lowercase, kebab-case convention."
              id="newRuleKey"
              invalid={!!newRuleKeyInputValidation.error}
              invalidText={newRuleKeyInputValidation.error}
              labelText="Rule key"
              name="newRuleKey"
              onBlur={newRuleKeyInputValidation.handleBlur}
              onChange={newRuleKeyInputValidation.handleChange}
              onInvalid={newRuleKeyInputValidation.handleInvalid}
              pattern={lowercaseKebabCasePattern.source}
              required
            />
            <input type="hidden" name="toEnvironmentId" readOnly value={environment.id} />
            <input type="hidden" name="existingRuleId" readOnly value={existingRule.id} />
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button kind="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            label={formState.status === ActionStatus.Success ? 'Rule copied' : 'Copy rule'}
            onSubmitDone={onSuccess}
            status={formState.status}
            variant={SubmitButtonVariant.Full}
          />
        </ModalFooter>
      </ComposedModal>
    </form>
  );
}
