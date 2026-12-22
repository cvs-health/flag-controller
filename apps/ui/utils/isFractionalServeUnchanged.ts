// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { isEqual } from 'es-toolkit/predicate';
import { RulesServeAction, type FractionalWeight, type RulesJoined } from 'shared-types';

import type { ParsedFeatureFlagRule } from './featureFlagRulesFormDataToRules';

function normalizeWeights(weights: FractionalWeight[]) {
  return weights.filter(([, weight]) => weight !== 0).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function isFractionalServeUnchanged(
  existingRule: Pick<RulesJoined, 'serveFractionalId' | 'serveFractional'>,
  updatedRule: Pick<ParsedFeatureFlagRule, 'serveFractionalId' | 'serve'>,
) {
  const { serveFractionalId, serveFractional } = existingRule;
  const { serve, serveFractionalId: updatedFractionalId } = updatedRule;

  if (!serveFractionalId) {
    return false;
  }
  if (!serve) {
    return serveFractionalId === updatedFractionalId;
  }
  if (serve.action !== RulesServeAction.Update || serve.id !== serveFractionalId || !serveFractional) {
    return false;
  }

  return (
    serve.value.type === serveFractional.type &&
    (serve.value.var ?? '') === (serveFractional.var ?? '') &&
    isEqual(normalizeWeights(serve.value.weights), normalizeWeights(serveFractional.weights))
  );
}

export default isFractionalServeUnchanged;
