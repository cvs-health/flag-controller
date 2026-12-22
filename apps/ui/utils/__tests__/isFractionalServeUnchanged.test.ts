// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import {
  FractionalType,
  RuleServeType,
  RulesServeAction,
  type FractionalsTableColumns,
  type UpdateFractional,
} from 'shared-types';
import { describe, expect, it } from 'vitest';

import isFractionalServeUnchanged from '../isFractionalServeUnchanged';

const fractional: FractionalsTableColumns = {
  id: 'fractional-1',
  type: FractionalType.Contextual,
  var: 'user.address.city',
  weights: [
    ['var-b', 40],
    ['var-a', 60],
  ],
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
  deletedAt: null,
};
const existingRule = { serveFractionalId: fractional.id, serveFractional: fractional };
const serve: UpdateFractional = {
  type: RuleServeType.Fractional,
  action: RulesServeAction.Update,
  id: fractional.id,
  value: {
    type: FractionalType.Contextual,
    var: 'user.address.city',
    weights: [
      ['var-a', 60],
      ['var-b', 40],
      ['var-c', 0],
    ],
  },
};
const updatedRule = { serveFractionalId: fractional.id, serve };

describe('isFractionalServeUnchanged', () => {
  it('treats reordered weights and additional zero weights as unchanged without mutating them', () => {
    expect(isFractionalServeUnchanged(existingRule, updatedRule)).toEqual(true);
    expect(fractional.weights).toEqual([
      ['var-b', 40],
      ['var-a', 60],
    ]);
    expect(serve.value.weights).toEqual([
      ['var-a', 60],
      ['var-b', 40],
      ['var-c', 0],
    ]);
  });

  it('compares fractional IDs when no serve object is supplied', () => {
    expect(isFractionalServeUnchanged(existingRule, { serve: null, serveFractionalId: fractional.id })).toEqual(true);
    expect(isFractionalServeUnchanged(existingRule, { serve: null, serveFractionalId: 'other' })).toEqual(false);
    expect(isFractionalServeUnchanged({ ...existingRule, serveFractionalId: null }, updatedRule)).toEqual(false);
  });

  it('treats created fractionals, different IDs, and missing existing data as changed', () => {
    const createServe = {
      type: RuleServeType.Fractional,
      action: RulesServeAction.Create,
      value: serve.value,
    } as const;

    expect(isFractionalServeUnchanged(existingRule, { ...updatedRule, serve: createServe })).toEqual(false);
    expect(isFractionalServeUnchanged(existingRule, { ...updatedRule, serve: { ...serve, id: 'other' } })).toEqual(
      false,
    );
    expect(isFractionalServeUnchanged({ ...existingRule, serveFractional: null }, updatedRule)).toEqual(false);
  });

  it('detects changes to the type, variable, or weights', () => {
    expect(
      isFractionalServeUnchanged(existingRule, {
        ...updatedRule,
        serve: { ...serve, value: { ...serve.value, type: FractionalType.WeightOnly } },
      }),
    ).toEqual(false);
    expect(
      isFractionalServeUnchanged(existingRule, {
        ...updatedRule,
        serve: { ...serve, value: { ...serve.value, var: 'user.address.zip' } },
      }),
    ).toEqual(false);
    expect(
      isFractionalServeUnchanged(existingRule, {
        ...updatedRule,
        serve: { ...serve, value: { ...serve.value, weights: [['var-a', 100]] } },
      }),
    ).toEqual(false);
  });

  it('treats a null and empty variable as equivalent', () => {
    const existing = { ...existingRule, serveFractional: { ...fractional, var: null } };
    const updated = { ...updatedRule, serve: { ...serve, value: { ...serve.value, var: '' } } };

    expect(isFractionalServeUnchanged(existing, updated)).toEqual(true);
  });
});
