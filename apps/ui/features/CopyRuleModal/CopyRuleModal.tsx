// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FlagVariationsTableColumns } from 'shared-types';
import { Button, ComposedModal, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { type SubmitEvent, useActionState, useEffect } from 'react';

import copyRule, { type CopyRuleActionState } from '../../actions/copyRule';
import styles from './CopyRuleModal.module.scss';
import type { Environment } from '../../typings/environments';
import type { FeatureFlagRuleSummary } from '../../typings/rules';
import { ActionStatus } from '../../typings/common';
import { CopyRuleStep } from '../../schemas/copyRule';
import { RuleSummary } from '../../components/RuleSummary/RuleSummary';
import { SubmitButton, SubmitButtonVariant } from '../../components/SubmitButton/SubmitButton';
import { environmentLabels } from '../../constants/common';

export interface RuleToCopy {
  id: string;
  isChanged: boolean;
  key: string;
  summary: FeatureFlagRuleSummary;
}

interface CopyRuleModalProps {
  environment: Environment;
  existingRule: RuleToCopy;
  onClose: () => void;
  onDuplicateKey: (ruleKey: string) => void;
  onSuccess: () => void;
  open: boolean;
  segments: Map<string, string>;
  variations: FlagVariationsTableColumns[];
}

export function CopyRuleModal({
  environment,
  existingRule,
  onClose,
  onDuplicateKey,
  onSuccess,
  open,
  segments,
  variations,
}: CopyRuleModalProps) {
  const initialActionState: CopyRuleActionState = {
    form: {
      newRuleKey: '',
      existingRuleId: existingRule.id,
      toEnvironmentId: environment.id,
    },
    status: ActionStatus.Idle,
    step: CopyRuleStep.Confirmation,
  };
  const environmentLabel = environmentLabels[environment.key];
  const [formState, formAction] = useActionState(copyRule, initialActionState);

  useEffect(() => {
    if (formState.status === ActionStatus.Error && formState.step === CopyRuleStep.DuplicateKey) {
      onDuplicateKey(formState.form.newRuleKey);
    }
  }, [formState.status, formState.step, formState.form.newRuleKey, onDuplicateKey]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.stopPropagation();
  }

  return (
    <form name="copyRuleModal" action={formAction} onSubmit={handleSubmit}>
      <ComposedModal
        aria-label="Copy rule modal"
        id="copyRuleModal"
        onClose={onClose}
        open={open}
        preventCloseOnClickOutside
      >
        <ModalHeader title={`Are you sure you want to copy this rule to ${environmentLabel}?`} />
        <ModalBody>
          <p className={styles.description}>
            The rule will appear at the bottom of your {environmentLabel} rule list with -copy appended, and will be
            saved to the target environment.
          </p>
          {existingRule.isChanged && (
            <InlineNotification
              kind="warning"
              subtitle="Only the saved version of this rule will be copied. Your unsaved changes won't be included."
              title="Unsaved changes won't be copied."
            />
          )}
          <div className={styles.summary}>
            <span className={styles.ruleKey}>{existingRule.key}</span>
            <RuleSummary
              conditions={existingRule.summary.conditions}
              hideLabel
              segments={segments}
              serveFractional={existingRule.summary.serveFractional}
              serveVariationId={existingRule.summary.serveVariationId}
              variations={variations}
            />
          </div>
          <input type="hidden" name="newRuleKey" readOnly value={`${existingRule.key}-copy`} />
          <input type="hidden" name="toEnvironmentId" readOnly value={environment.id} />
          <input type="hidden" name="existingRuleId" readOnly value={existingRule.id} />
        </ModalBody>
        <ModalFooter>
          <Button kind="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            label={formState.status === ActionStatus.Success ? 'Rule copied' : `Yes, copy to ${environmentLabel}`}
            onSubmitDone={onSuccess}
            status={formState.status}
            variant={SubmitButtonVariant.Full}
          />
        </ModalFooter>
      </ComposedModal>
    </form>
  );
}
