// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { SubjectType } from 'shared-types';

import compareFeatureFlagEnvironments from './compareFeatureFlagEnvironments';
import compareFeatureFlags from './compareFeatureFlags';
import compareRules from './compareRules';
import compareSegments from './compareSegments';
import compareVariations from './compareVariations';
import valueToString from './valueToString';
import { type ChangeDataTypes, type DiffChanges, DiffType } from '../typings/audits';

type Data = ChangeDataTypes[keyof ChangeDataTypes];

function compareAuditEntryData(subjectType: SubjectType, oldData: Data, newData: Data): DiffChanges {
  const baseChanges = {
    [DiffType.Add]: [],
    [DiffType.Change]: [],
    [DiffType.Remove]: [],
  };

  if (oldData && newData) {
    if (subjectType === SubjectType.FeatureFlag) {
      return {
        ...baseChanges,
        [DiffType.Change]: compareFeatureFlags(oldData as ChangeDataTypes['flag'], newData as ChangeDataTypes['flag']),
      };
    }
    if (subjectType === SubjectType.FeatureFlagEnvironment) {
      return {
        ...baseChanges,
        [DiffType.Change]: compareFeatureFlagEnvironments(
          oldData as ChangeDataTypes['flagEnvironment'],
          newData as ChangeDataTypes['flagEnvironment'],
        ),
      };
    }
    if (subjectType === SubjectType.Rule) {
      return {
        ...baseChanges,
        [DiffType.Change]: compareRules(oldData as ChangeDataTypes['rule'], newData as ChangeDataTypes['rule']),
      };
    }
    if (subjectType === SubjectType.Variation) {
      return compareVariations(oldData as ChangeDataTypes['variation'], newData as ChangeDataTypes['variation']);
    }

    if (subjectType === SubjectType.Segment) {
      return {
        ...baseChanges,
        [DiffType.Change]: compareSegments(
          oldData as ChangeDataTypes['segment'],
          newData as ChangeDataTypes['segment'],
        ),
      };
    }

    if (subjectType === SubjectType.User) {
      const { active: oldActive } = oldData as ChangeDataTypes['user'];
      const { active: newActive } = newData as ChangeDataTypes['user'];

      return {
        ...baseChanges,
        [DiffType.Change]:
          oldActive === newActive
            ? []
            : [{ property: 'active', oldValue: valueToString(oldActive), newValue: valueToString(newActive) }],
      };
    }

    // A user joining or leaving a team, audited as `{ member: null }` on one side and their email on the other.
    if (subjectType === SubjectType.Team && ('member' in oldData || 'member' in newData)) {
      const oldValue = valueToString((oldData as ChangeDataTypes['teamMember']).member);
      const newValue = valueToString((newData as ChangeDataTypes['teamMember']).member);
      const change = { property: 'member', oldValue, newValue };

      return {
        ...baseChanges,
        [DiffType.Add]: !oldValue && newValue ? [change] : [],
        [DiffType.Change]: oldValue && newValue && oldValue !== newValue ? [change] : [],
        [DiffType.Remove]: oldValue && !newValue ? [change] : [],
      };
    }
  }

  return baseChanges;
}

export default compareAuditEntryData;
