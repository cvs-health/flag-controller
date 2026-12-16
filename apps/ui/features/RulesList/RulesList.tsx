// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { Activity, Fragment, useCallback, useMemo, useState } from 'react';
import {
  EnvironmentKey,
  type RulesJoined,
  type FlagVariationsTableColumns,
  type SegmentsTableColumns,
} from 'shared-types';
import { Stack } from '@carbon/react';
import { createPortal } from 'react-dom';

import generateConditionId from '../../utils/generateConditionId';
import mapIdTo from '../../utils/mapIdTo';
import type { Environment } from '../../typings/environments';
import type { PendingFeatureFlagRule } from '../../typings/rules';
import type { RuleToCopy } from '../CopyRuleModal/CopyRuleModal';
import { CopyRuleModal } from '../CopyRuleModal/CopyRuleModal';
import { DuplicateRuleKeyModal } from '../DuplicateRuleKeyModal/DuplicateRuleKeyModal';
import { DefaultRule } from '../DefaultRule/DefaultRule';
import { FeatureFlagRule } from '../FeatureFlagRule/FeatureFlagRule';
import { ReadOnlyFeatureFlagRule } from '../../components/ReadOnlyFeatureFlagRule/ReadOnlyFeatureFlagRule';
import isExistingRuleChanged from '../../utils/isExistingRuleChanged';

interface RulesListProps {
  defaultVariationId: string;
  environment: Environment;
  environments: Environment[];
  existingRules: RulesJoined[];
  rules: PendingFeatureFlagRule[];
  segments: SegmentsTableColumns[];
  variations: FlagVariationsTableColumns[];
}

export default function RulesList({
  defaultVariationId,
  environment,
  environments,
  existingRules,
  rules,
  segments,
  variations,
}: RulesListProps) {
  const [ruleToCopy, setRuleToCopy] = useState<RuleToCopy | null>(null);
  const [duplicateKey, setDuplicateKey] = useState<string | null>(null);
  const [markedForRemoval, setMarkedForRemoval] = useState<Record<string, boolean>>({});
  const addIdToRuleConditions = useCallback((ruleId: string, conditions: PendingFeatureFlagRule['conditions']) => {
    return conditions.map((condition, conditionIndex) => ({
      ...condition,
      id: generateConditionId(ruleId, conditionIndex),
    }));
  }, []);
  const rulesWithIdConditions = useMemo(
    () =>
      rules.map((rule) => ({
        ...rule,
        conditions: addIdToRuleConditions(rule.id, rule.conditions),
      })),
    [rules, addIdToRuleConditions],
  );
  const copyToEnvironment = useMemo(() => {
    const copyToEnvironmentKey =
      environment.key === EnvironmentKey.Development ? EnvironmentKey.Production : EnvironmentKey.Development;
    const copyToEnvironment = environments.find((environment) => environment.key === copyToEnvironmentKey);

    return copyToEnvironment || environment;
  }, [environment, environments]);
  const segmentsById = useMemo(() => {
    return mapIdTo(segments, 'key');
  }, [segments]);
  const existingRulesById = useMemo(() => {
    return mapIdTo(existingRules);
  }, [existingRules]);

  function handleRemoveRule(ruleId: string) {
    setMarkedForRemoval({ ...markedForRemoval, [ruleId]: true });
  }

  function handleCancelRemoval(ruleId: string) {
    setMarkedForRemoval({ ...markedForRemoval, [ruleId]: false });
  }

  function handleCloseCopyRuleModal() {
    resetCopyState();
  }

  function handleCopyRuleSuccess() {
    resetCopyState();
  }

  function resetCopyState() {
    setRuleToCopy(null);
    setDuplicateKey(null);
  }

  function handleCopyRule(ruleId: string) {
    const rule = rules.find((rule) => rule.id === ruleId);

    if (rule) {
      const existingRule = existingRulesById.get(rule.id);
      console.log('the existing rule', existingRule);
      const isChanged =
        existingRule && !rule.created ? isExistingRuleChanged(existingRule, { ...rule, serve: null }) : false;

      setDuplicateKey(null);
      setRuleToCopy({
        id: rule.id,
        isChanged,
        key: rule.key,
        summary: {
          conditions: addIdToRuleConditions(rule.id, rule.conditions),
          serveVariationId: rule.serveVariationId,
          serveFractional: rule.serveFractional,
        },
      });
    }
  }

  return (
    <Stack gap={7}>
      {rulesWithIdConditions.map((rule, index) => {
        const ruleMarkedForRemoval = markedForRemoval[rule.id] ?? false;
        const newRule = 'created' in rule ? rule.created : false;

        if (ruleMarkedForRemoval && newRule) {
          return null;
        }

        return (
          <Fragment key={rule.id}>
            <Activity key={rule.id} mode={!ruleMarkedForRemoval ? 'visible' : 'hidden'}>
              <FeatureFlagRule
                assignedKey={rule.key}
                defaultConditions={rule.conditions}
                id={rule.id}
                newRule={newRule}
                copyToEnvironment={copyToEnvironment}
                onCopyRule={handleCopyRule}
                onRemoveRule={handleRemoveRule}
                orderPosition={index}
                segments={segments}
                serveFractional={rule.serveFractional}
                serveVariationId={rule.serveVariationId}
                variations={variations}
              />
            </Activity>
            {ruleMarkedForRemoval ? (
              <ReadOnlyFeatureFlagRule
                assignedKey={rule.key}
                conditions={rule.conditions}
                id={rule.id}
                markedForRemoval
                onCancelRemoval={handleCancelRemoval}
                orderPosition={index}
                segments={segments}
                serveFractional={rule.serveFractional}
                serveVariationId={rule.serveVariationId}
                variations={variations}
              />
            ) : null}
            <input type="hidden" name="removed" value={String(ruleMarkedForRemoval)} readOnly />
            <input type="hidden" name="id" value={rule.id} readOnly />
            <input type="hidden" name="created" value={newRule?.toString() || 'false'} readOnly />
          </Fragment>
        );
      })}
      <DefaultRule defaultVariationId={defaultVariationId} variations={variations} />
      {ruleToCopy &&
        createPortal(
          duplicateKey !== null ? (
            <DuplicateRuleKeyModal
              environment={copyToEnvironment}
              existingRule={ruleToCopy}
              onClose={handleCloseCopyRuleModal}
              onSuccess={handleCopyRuleSuccess}
              open
              ruleKey={duplicateKey}
            />
          ) : (
            <CopyRuleModal
              environment={copyToEnvironment}
              existingRule={ruleToCopy}
              onClose={handleCloseCopyRuleModal}
              onDuplicateKey={setDuplicateKey}
              onSuccess={handleCopyRuleSuccess}
              open
              segments={segmentsById}
              variations={variations}
            />
          ),
          window.document.body,
        )}
    </Stack>
  );
}
