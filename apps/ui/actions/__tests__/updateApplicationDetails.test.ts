// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ErrorCode } from 'shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { patchApplicationUrl } from '../../api/requests/patchApplication';
import resolvePromiseWithData from '../../test/resolvePromiseWithData';
import resolvePromiseWithProblem from '../../test/resolvePromiseWithProblem';
import { ActionStatus } from '../../typings/common';
import updateApplicationDetails from '../updateApplicationDetails';

describe('updateApplicationDetails', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updates application details successfully', async () => {
    const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue(resolvePromiseWithData([]));
    const previousState = {
      form: { applicationId: 'application-id', description: 'old description' },
      status: ActionStatus.Idle,
    };
    const formData = new FormData();
    formData.append('applicationId', 'application-id');
    formData.append('description', 'new description');

    const result = await updateApplicationDetails(previousState, formData);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `${process.env.API_BASE_URL}${patchApplicationUrl('application-id')}`,
      {
        headers: {
          'Content-Type': 'application/json',
          cookie: '',
        },
        method: 'PATCH',
        body: JSON.stringify({ description: 'new description' }),
      },
    );
    expect(result).toEqual({
      form: { applicationId: 'application-id', description: 'new description' },
      status: ActionStatus.Success,
    });
  });

  it('returns validation errors without making a request', async () => {
    const fetchMock = vi.spyOn(global, 'fetch');
    const formData = new FormData();
    formData.append('applicationId', 'application-id');
    formData.append('description', '');

    const result = await updateApplicationDetails(
      { form: { applicationId: 'application-id', description: 'old description' }, status: ActionStatus.Idle },
      formData,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.status).toBe(ActionStatus.Error);
    expect(result.form).toEqual({ applicationId: 'application-id', description: '' });
    expect(result.errors?.fieldErrors?.description).toEqual(['Description is required.']);
  });

  it('surfaces the API message when the update fails', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      resolvePromiseWithProblem(ErrorCode.NotFound, { detail: 'Application not found.' }),
    );
    const formData = new FormData();
    formData.append('applicationId', 'application-id');
    formData.append('description', 'new description');

    const result = await updateApplicationDetails(
      { form: { applicationId: 'application-id', description: 'old description' }, status: ActionStatus.Idle },
      formData,
    );

    expect(result.status).toBe(ActionStatus.Error);
    expect(result.form).toEqual({ applicationId: 'application-id', description: 'new description' });
    expect(result.errors?.actionError).toEqual({
      title: 'System error',
      subtitle: 'Application not found.',
    });
  });

  it('resets the status without making a request when form data is omitted', async () => {
    const fetchMock = vi.spyOn(global, 'fetch');
    const previousState = {
      form: { applicationId: 'application-id', description: 'description' },
      status: ActionStatus.Success,
    };

    const result = await updateApplicationDetails(previousState);

    expect(result).toEqual({ ...previousState, status: ActionStatus.Idle });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
