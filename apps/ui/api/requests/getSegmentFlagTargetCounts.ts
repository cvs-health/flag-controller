// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { SegmentFlagTargetCount } from 'shared-types';

import apiRequest from '../../utils/apiRequest';

export const getSegmentFlagTargetCountsUrl = (segmentId: string) => `segments/${segmentId}/flag-target-counts`;

async function getSegmentFlagTargetCounts(segmentId: string) {
  return await apiRequest<SegmentFlagTargetCount[]>(getSegmentFlagTargetCountsUrl(segmentId));
}

export default getSegmentFlagTargetCounts;
