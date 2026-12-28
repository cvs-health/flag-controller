// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import {
  Button,
  ComposedModal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  SelectSkeleton,
  Stack,
  TextArea,
  TextInput,
} from '@carbon/react';
import { type SubmitEvent, useActionState } from 'react';

import copyFeatureFlag, { type CopyFeatureFlagActionState } from '../../actions/copyFeatureFlag';
import useGetUserApplicationsQuery from '../../api/queries/useGetUserApplicationsQuery';
import useInputValidation from '../../hooks/useInputValidation';
import { ActionStatus } from '../../typings/common';
import { SubmitButton, SubmitButtonVariant } from '../../components/SubmitButton/SubmitButton';
import { copyFeatureFlagSchema } from '../../schemas/copyFeatureFlag';
import { lowercaseKebabCasePattern } from '../../constants/common';
import { useAuthClient } from '../../providers/AuthProvider';

interface CopyFeatureFlagModalProps {
  featureFlagId: string;
  defaultApplicationId: string;
  onClose: () => void;
  onSuccess: () => void;
  open: boolean;
  featureFlagKey: string;
}

export function CopyFeatureFlagModal({
  onClose,
  onSuccess,
  open,
  featureFlagKey,
  featureFlagId,
  defaultApplicationId,
}: CopyFeatureFlagModalProps) {
  const authClient = useAuthClient();
  const session = authClient.useSession();
  const getUserApplicationsQuery = useGetUserApplicationsQuery(session.data?.user.id || '');
  const applications = getUserApplicationsQuery.data?.data || [];
  const initialActionState: CopyFeatureFlagActionState = {
    form: {
      description: '',
      featureFlagId,
      key: `${featureFlagKey}-copy`,
      targetApplicationId: defaultApplicationId,
    },
    status: ActionStatus.Idle,
  };
  const [formState, formAction] = useActionState(copyFeatureFlag, initialActionState);
  const featureFlagKeyInputValidation = useInputValidation({
    serverError: formState.errors?.fieldErrors?.key,
    schema: copyFeatureFlagSchema.shape.key,
  });
  const descriptionInputValidation = useInputValidation({
    serverError: formState.errors?.fieldErrors?.description,
    schema: copyFeatureFlagSchema.shape.description,
  });
  const applicationInputValidation = useInputValidation({
    serverError: formState.errors?.fieldErrors?.targetApplicationId,
    schema: copyFeatureFlagSchema.shape.targetApplicationId,
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.stopPropagation();
  }

  return (
    <form name="copyFeatureFlagModal" action={formAction} onSubmit={handleSubmit}>
      <ComposedModal
        aria-label={`Copy flag: "${featureFlagKey}"`}
        id="copyFeatureFlagModal"
        onClose={onClose}
        open={open}
        preventCloseOnClickOutside
      >
        <ModalHeader
          title={
            <span>
              Copy flag: <strong>{featureFlagKey}</strong>
            </span>
          }
        />
        <ModalBody>
          <Stack gap={5}>
            <TextInput
              defaultValue={formState.form.key}
              data-modal-primary-focus
              helperText="Flag key cannot be changed in the future"
              id="key"
              invalid={!!featureFlagKeyInputValidation.error}
              invalidText={featureFlagKeyInputValidation.error}
              labelText="Flag key"
              name="key"
              onBlur={featureFlagKeyInputValidation.handleBlur}
              onChange={featureFlagKeyInputValidation.handleChange}
              onInvalid={featureFlagKeyInputValidation.handleInvalid}
              pattern={lowercaseKebabCasePattern.source}
              required
            />
            <TextArea
              enableCounter
              id="description"
              invalid={!!descriptionInputValidation.error}
              invalidText={descriptionInputValidation.error}
              name="description"
              labelText="Description"
              placeholder=""
              defaultValue={formState.form.description}
              onBlur={descriptionInputValidation.handleBlur}
              onChange={descriptionInputValidation.handleChange}
              onInvalid={descriptionInputValidation.handleInvalid}
              required
              rows={2}
              maxCount={100}
            />
            {getUserApplicationsQuery.isPending ? (
              <SelectSkeleton />
            ) : (
              <Select
                id="targetApplicationId"
                invalid={!!applicationInputValidation.error}
                invalidText={applicationInputValidation.error}
                labelText="Application"
                name="targetApplicationId"
                defaultValue={formState.form.targetApplicationId}
                onBlur={applicationInputValidation.handleBlur}
                onChange={applicationInputValidation.handleChange}
                onInvalid={applicationInputValidation.handleInvalid}
              >
                {applications.map((application) => (
                  <SelectItem value={application.id} text={application.name} key={application.id} />
                ))}
              </Select>
            )}
            <input type="hidden" name="featureFlagId" readOnly value={formState.form.featureFlagId} />
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button kind="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton
            label={formState.status === ActionStatus.Success ? 'Flag copied' : 'Copy flag'}
            onSubmitDone={onSuccess}
            status={formState.status}
            variant={SubmitButtonVariant.Full}
          />
        </ModalFooter>
      </ComposedModal>
    </form>
  );
}
