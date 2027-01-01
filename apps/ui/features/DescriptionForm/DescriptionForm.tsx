// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';
import { Edit } from '@carbon/icons-react';
import { startTransition, useActionState, useEffect, useState } from 'react';

import styles from './DescriptionForm.module.scss';
import useInputValidation from '../../hooks/useInputValidation';
import { Form, IconButton, InlineNotification, TextArea } from '../../components/Carbon';
import { SubmitButton } from '../../components/SubmitButton/SubmitButton';
import { descriptionFieldSchema } from '../../schemas/common';
import { type ActionState, ActionStatus } from '../../typings/common';

type DescriptionFormData<F extends Record<string, string>> = F & { description: string };

type DescriptionFormAction<F extends Record<string, string>> = (
  state: ActionState<DescriptionFormData<F>>,
  formData?: FormData,
) => Promise<ActionState<DescriptionFormData<F>>>;

interface DescriptionFormProps<F extends Record<string, string>> {
  defaultDescription: string;
  readOnly?: boolean;
  subjectLabel: string;
  action: DescriptionFormAction<F>;
  identityField: F;
}

export function DescriptionForm<F extends Record<string, string>>({
  defaultDescription,
  identityField,
  readOnly = true,
  action,
  subjectLabel,
}: DescriptionFormProps<F>) {
  const initialState: ActionState<DescriptionFormData<F>> = {
    status: ActionStatus.Idle,
    form: {
      description: defaultDescription,
      ...identityField,
    },
  };
  const [editing, setEditing] = useState(false);
  const [formState, formAction] = useActionState(action, initialState);
  const descriptionInputValidation = useInputValidation({
    serverError: formState.errors?.fieldErrors?.description,
    schema: descriptionFieldSchema,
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
    <Form action={formAction} name="description">
      <div className={styles.description}>
        <TextArea
          defaultValue={formState.form.description}
          enableCounter
          id="description"
          invalid={!!descriptionInputValidation.error}
          invalidText={descriptionInputValidation.error}
          labelText={`${subjectLabel} description`}
          name="description"
          onBlur={editing && !readOnly ? descriptionInputValidation.handleBlur : undefined}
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
      {Object.entries(identityField).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} readOnly />
      ))}
    </Form>
  );
}
