// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { Segment } from 'shared-types';

import apiRequest from '../../utils/apiRequest';

export interface PatchApplicationRequestPayload {
  applicationId: string;
  body: PatchApplicationRequest;
}

interface PatchApplicationRequest extends Pick<Segment, 'description'> {}

export const patchApplicationUrl = (applicationId: string) => `applications/${applicationId}`;

async function patchApplication(requestPayload: PatchApplicationRequestPayload) {
  return await apiRequest<PatchApplicationRequestPayload>(patchApplicationUrl(requestPayload.applicationId), {
    method: 'PATCH',
    body: requestPayload.body,
  });
}

export default patchApplication;
