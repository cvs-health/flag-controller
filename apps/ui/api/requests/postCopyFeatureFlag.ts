// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import apiRequest from '../../utils/apiRequest';

export type CopyFeatureFlagPayload = {
  targetApplicationId: string;
  description: string;
  existingFeatureFlagId: string;
  key: string;
};

export const postCopyFeatureFlagUrl = (featureFlagId: string) => `feature-flags/${featureFlagId}/copy`;

async function postCopyFeatureFlag(requestPayload: CopyFeatureFlagPayload) {
  return await apiRequest(postCopyFeatureFlagUrl(requestPayload.existingFeatureFlagId), {
    method: 'POST',
    body: {
      key: requestPayload.key,
      targetApplicationId: requestPayload.targetApplicationId,
      description: requestPayload.description,
    },
  });
}

export default postCopyFeatureFlag;
