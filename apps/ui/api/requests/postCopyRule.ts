// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import apiRequest from '../../utils/apiRequest';

export type CopyRulePayload = {
  existingRuleId: string;
  newRuleKey: string;
  toEnvironmentId: string;
};

export const postCopyRuleUrl = (ruleId: string) => `rules/${ruleId}/copy`;

async function postCopyRule(requestPayload: CopyRulePayload) {
  return await apiRequest(postCopyRuleUrl(requestPayload.existingRuleId), {
    method: 'POST',
    body: {
      newRuleKey: requestPayload.newRuleKey,
      toEnvironmentId: requestPayload.toEnvironmentId,
    },
  });
}

export default postCopyRule;
