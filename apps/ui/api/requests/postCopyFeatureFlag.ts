// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import apiRequest from '../../utils/apiRequest';

export type CopyFeatureFlagPayload = {
  description: string;
  featureFlagId: string;
  key: string;
  targetApplicationId: string;
};

export const postCopyFeatureFlagUrl = (featureFlagId: string) => `feature-flags/${featureFlagId}/copy`;

async function postCopyFeatureFlag(requestPayload: CopyFeatureFlagPayload) {
  return await apiRequest(postCopyFeatureFlagUrl(requestPayload.featureFlagId), {
    method: 'POST',
    body: {
      description: requestPayload.description,
      key: requestPayload.key,
      targetApplicationId: requestPayload.targetApplicationId,
    },
  });
}

export default postCopyFeatureFlag;
