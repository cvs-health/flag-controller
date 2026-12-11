// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { Edit } from '@carbon/icons-react';
import { startTransition, useActionState, useEffect, useState } from 'react';

import styles from './SegmentDescription.module.scss';
import updateSegmentDetails, { type UpdateSegmentDetailsState } from '../../actions/updateSegmentDetails';
import useInputValidation from '../../hooks/useInputValidation';
import { Form, IconButton, InlineNotification, TextArea } from '../../components/Carbon';
import { updateSegmentDetailsSchema } from '../../schemas/updateDetails';
import { ActionStatus } from '../../typings/common';
import { SubmitButton } from '../../components/SubmitButton/SubmitButton';

interface SegmentDescriptionProps {
  className?: string;
  description: string;
  readOnly?: boolean;
  segmentId: string;
}

export function SegmentDescription({
  className = '',
  description,
  readOnly = true,
  segmentId,
}: SegmentDescriptionProps) {
  const initialState: UpdateSegmentDetailsState = {
    status: ActionStatus.Idle,
    form: {
      description,
      segmentId,
    },
  };
  const [editing, setEditing] = useState(false);
  const [formState, formAction] = useActionState(updateSegmentDetails, initialState);
  const descriptionInputValidation = useInputValidation({
    serverError: formState.errors?.fieldErrors?.description,
    schema: updateSegmentDetailsSchema.shape.description,
  });

  function handleEdit() {
    setEditing(true);
  }

  function handleSubmitDone() {
    setEditing(false);
  }

  // Reset the form status on success
  useEffect(() => {
    if (formState.status === ActionStatus.Success) {
      startTransition(() => {
        formAction();
      });
    }
  }, [formState.status, formAction]);

  return (
    <Form action={formAction} name="segment-description" className={className}>
      <div className={styles.description}>
        <TextArea
          defaultValue={formState.form.description || description}
          enableCounter
          id="description"
          invalid={!!descriptionInputValidation.error}
          invalidText={descriptionInputValidation.error}
          labelText="Segment description"
          name="description"
          onBlur={descriptionInputValidation.handleBlur}
          onChange={descriptionInputValidation.handleChange}
          onInvalid={descriptionInputValidation.handleInvalid}
          placeholder=""
          readOnly={!editing || readOnly}
          required
          rows={5}
        />
        {!readOnly && !editing ? (
          <IconButton label="Edit description" kind="ghost" onClick={handleEdit}>
            <Edit />
          </IconButton>
        ) : null}
        {!readOnly && editing ? (
          <SubmitButton label="Save" onSubmitDone={handleSubmitDone} size="sm" status={formState.status} kind="ghost" />
        ) : null}
      </div>
      {formState.errors?.actionError ? (
        <InlineNotification
          className={styles.notification}
          hideCloseButton
          kind="error"
          subtitle={formState.errors.actionError.subtitle}
          title={formState.errors.actionError.title}
        />
      ) : null}
      <input type="hidden" name="segmentId" value={segmentId} readOnly />
    </Form>
  );
}
