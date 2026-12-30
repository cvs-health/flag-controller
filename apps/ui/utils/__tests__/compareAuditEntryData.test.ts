// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { SubjectType } from 'shared-types';
import { describe, expect, it } from 'vitest';

import compareAuditEntryData from '../compareAuditEntryData';
import valueToString from '../valueToString';

describe('compareAuditEntryData', () => {
  it('should compare feature flag data', () => {
    const oldData = { name: 'old', enabled: true };
    const newData = { name: 'new', enabled: true };

    const result = compareAuditEntryData(SubjectType.FeatureFlag, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [{ property: 'name', oldValue: 'old', newValue: 'new' }],
      remove: [],
    });
  });

  it('should compare rule data', () => {
    const oldData = { key: 'old-key', conditions: [] };
    const newData = { key: 'new-key', conditions: [] };

    const result = compareAuditEntryData(SubjectType.Rule, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [{ property: 'key', oldValue: 'old-key', newValue: 'new-key' }],
      remove: [],
    });
  });

  it('should compare variation data', () => {
    const oldData = { key: 'cool' };
    const newData = { key: 'not-cool' };

    const result = compareAuditEntryData(SubjectType.Variation, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [{ property: 'key', oldValue: 'cool', newValue: 'not-cool' }],
      remove: [],
    });
  });

  it.each([
    [{ active: true }, { active: false }, [{ property: 'active', oldValue: 'true', newValue: 'false' }]],
    [{ active: true }, { active: true }, []],
  ])('should compare user data %o to %o', (oldData, newData, change) => {
    expect(compareAuditEntryData(SubjectType.User, oldData, newData)).toEqual({ add: [], change, remove: [] });
  });

  it.each([
    [{ member: null }, { member: 'ada@example.com' }, 'add'],
    [{ member: 'ada@example.com' }, { member: null }, 'remove'],
  ])('should compare team membership %o to %o', (oldData, newData, type) => {
    const change = [{ property: 'member', oldValue: oldData.member ?? '', newValue: newData.member ?? '' }];

    expect(compareAuditEntryData(SubjectType.Team, oldData, newData)).toEqual({
      add: [],
      change: [],
      remove: [],
      [type]: change,
    });
  });

  it('should compare segment data', () => {
    const oldData = { description: 'old', key: 'segment1' };
    const newData = { description: 'new', key: 'segment1' };

    const result = compareAuditEntryData(SubjectType.Segment, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [{ property: 'description', oldValue: 'old', newValue: 'new' }],
      remove: [],
    });
  });

  it('should compare an application by its team and description only, naming the team where the row has it', () => {
    const oldData = { name: 'checkout', teamId: 'team-1', description: null, updatedAt: '2026-01-01' };
    const newData = {
      name: 'checkout',
      teamId: 'team-2',
      teamName: 'payments',
      description: 'Checkout',
      updatedAt: '2026-01-02',
    };

    const result = compareAuditEntryData(SubjectType.Application, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [
        { property: 'teamId', oldValue: 'team-1', newValue: 'payments' },
        { property: 'description', oldValue: valueToString(null), newValue: 'Checkout' },
      ],
      remove: [],
    });
  });

  it('should return empty changes when no data provided', () => {
    const result = compareAuditEntryData(SubjectType.FeatureFlag, null, null);

    expect(result).toEqual({
      add: [],
      change: [],
      remove: [],
    });
  });

  it('should return empty changes when only old data provided', () => {
    const oldData = { name: 'old' };

    const result = compareAuditEntryData(SubjectType.FeatureFlag, oldData, null);

    expect(result).toEqual({
      add: [],
      change: [],
      remove: [],
    });
  });

  it('should return empty changes when only new data provided', () => {
    const newData = { name: 'new' };

    const result = compareAuditEntryData(SubjectType.FeatureFlag, null, newData);

    expect(result).toEqual({
      add: [],
      change: [],
      remove: [],
    });
  });

  it('should handle unknown subject type', () => {
    const oldData = { name: 'old' };
    const newData = { name: 'new' };

    const result = compareAuditEntryData('unknown' as SubjectType, oldData, newData);

    expect(result).toEqual({
      add: [],
      change: [],
      remove: [],
    });
  });
});
