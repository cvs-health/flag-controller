// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import classNames from 'classnames';
import {
  Button,
  ExpandableTile,
  Layer,
  MenuItem,
  OverflowMenu,
  Stack,
  TileAboveTheFoldContent,
  TileBelowTheFoldContent,
} from '@carbon/react';
import {
  type FlagVariationsTableColumns,
  type FractionalsTableColumns,
  FractionalType,
  Operator,
  RuleConditionValueType,
  RuleServeType,
  type SegmentsTableColumns,
  RuleConditionType,
  Clause,
} from 'shared-types';
import { type ChangeEvent, type FocusEvent, useMemo, useState } from 'react';
import { Delete, Edit, Copy } from '@carbon/icons-react';

import CircleBadge from '../../components/CircleBadge/CircleBadge';
import Divider from '../../components/Divider/Divider';
import RuleHeadingTile from '../../components/RuleHeadingTile/RuleHeadingTile';
import generateConditionId from '../../utils/generateConditionId';
import getCurrentTimeZone from '../../utils/getCurrentTimeZone';
import mapIdTo from '../../utils/mapIdTo';
import styles from './FeatureFlagRule.module.scss';
import type { Environment } from '../../typings/environments';
import type { RuleConditionWithId, FeatureFlagRuleSummary } from '../../typings/rules';
import { ContextRuleCondition } from '../../components/ContextRuleCondition/ContextRuleCondition';
import { MenuButton } from '../../components/Carbon';
import { OverflowIconMenuItem } from '../../components/OverflowIconMenuItem/OverflowIconMenuItem';
import { RuleConditional, SegmentRuleConditional } from '../../typings/rules';
import { RuleKeyInput } from '../../components/RuleKeyInput/RuleKeyInput';
import { RuleServeSelect } from '../../components/RuleServeSelect/RuleServeSelect';
import { RuleSummary } from '../../components/RuleSummary/RuleSummary';
import { SegmentRuleCondition } from '../../components/SegmentRuleCondition/SegmentRuleCondition';
import { TimeRuleCondition } from '../../components/TimeRuleCondition/TimeRuleCondition';
import { WEIGHTED_ROLLOUT_ID } from '../../constants/rules';
import { WeightRollout } from '../WeightRollout/WeightRollout';
import { environmentLabels } from '../../constants/common';
import { parseFeatureFlagRule } from '../../utils/parseFeatureFlagRule';

interface FeatureFlagRuleProps {
  assignedKey: string;
  className?: string;
  copyToEnvironment: Environment | null;
  defaultConditions: RuleConditionWithId[];
  id: string;
  newRule?: boolean;
  onCopyRule: (ruleId: string) => void;
  onRemoveRule: (ruleId: string) => void;
  orderPosition: number;
  segments: SegmentsTableColumns[];
  serveFractional: FractionalsTableColumns | null;
  serveVariationId: string | null;
  variations: FlagVariationsTableColumns[];
}

export function FeatureFlagRule({
  assignedKey,
  className = '',
  copyToEnvironment,
  defaultConditions = [],
  id,
  newRule = false,
  onCopyRule,
  onRemoveRule,
  orderPosition,
  serveVariationId = null,
  serveFractional = null,
  variations = [],
  segments = [],
}: FeatureFlagRuleProps) {
  const [conditions, setConditions] = useState<RuleConditionWithId[]>(defaultConditions);
  const [summary, setSummary] = useState<FeatureFlagRuleSummary>({
    conditions,
    serveVariationId,
    serveFractional: serveFractional ? { var: serveFractional.var, weights: serveFractional.weights } : null,
  });
  const [formInvalid, setFormInvalid] = useState(false);
  const [expanded, setExpanded] = useState(newRule);
  const [serveType, setServeType] = useState(serveFractional ? RuleServeType.Fractional : RuleServeType.Variation);
  const segmentsById = useMemo(() => {
    return mapIdTo(segments, 'key');
  }, [segments]);

  function handleRemoveCondition(id: string) {
    const updatedConditions = conditions.filter((condition) => condition.id !== id);

    setConditions(updatedConditions);
  }

  function handleRemoveRule() {
    onRemoveRule(id);
  }

  function handleCancelEdit() {
    setConditions(defaultConditions);
    setExpanded(false);
  }

  function toggleExpanded() {
    setExpanded(!expanded);
  }

  function handleAddContextCondition() {
    setConditions([
      ...conditions,
      {
        clause: Clause.And,
        context: 'user',
        operator: Operator.LooseEquals,
        values: '',
        id: generateConditionId(id, conditions.length, conditions),
        type: RuleConditionType.Context,
        valuesType: RuleConditionValueType.String,
      },
    ]);
  }

  function handleAddSegmentCondition() {
    setConditions([
      ...conditions,
      {
        clause: Clause.And,
        id: generateConditionId(id, conditions.length, conditions),
        operator: Operator.LooseEquals,
        segmentId: segments[0]?.id || '',
        type: RuleConditionType.Segment,
      },
    ]);
  }

  function handleAddTimeCondition() {
    setConditions([
      ...conditions,
      {
        clause: Clause.And,
        endDate: null,
        id: generateConditionId(id, conditions.length, conditions),
        operator: Operator.GreaterThan,
        startDate: new Date().toISOString(),
        startDateTimeZone: getCurrentTimeZone(),
        endDateTimeZone: getCurrentTimeZone(),
        type: RuleConditionType.Time,
      },
    ]);
  }

  function handleRuleServeChange(event: ChangeEvent<HTMLSelectElement>) {
    const weightedRolloutId = serveFractional?.id ?? WEIGHTED_ROLLOUT_ID;

    setServeType(event.target.value === weightedRolloutId ? RuleServeType.Fractional : RuleServeType.Variation);
  }

  function handleInvalid() {
    setFormInvalid(true);
  }

  function handleFieldsetChange(event: ChangeEvent<HTMLFieldSetElement>) {
    // Errors are only shown on blur or submit, so a change can clear the error but never show it
    if (!event.currentTarget.matches(':invalid')) {
      setFormInvalid(false);
    }
  }

  function handleBlur(event: FocusEvent<HTMLFieldSetElement>) {
    if (event.target.matches(':invalid')) {
      setFormInvalid(true);
    }

    if (event.currentTarget.form) {
      const formData = new FormData(event.currentTarget.form);
      const rule = parseFeatureFlagRule(formData, assignedKey, orderPosition);
      const fractional = rule.serve ? { var: rule.serve.value.var, weights: rule.serve.value.weights } : null;
      setSummary({ conditions: rule.conditions, serveVariationId: rule.serveVariationId, serveFractional: fractional });
    }
  }

  function handleCopyRule() {
    onCopyRule(id);
  }

  return (
    <div id={`rule-${id}`} className={classNames(styles.root, className)}>
      <RuleHeadingTile
        actions={
          <OverflowMenu>
            <OverflowIconMenuItem icon={Edit} itemText="Edit" onClick={toggleExpanded} />
            {!newRule && copyToEnvironment && (
              <OverflowIconMenuItem
                icon={Copy}
                itemText={`Copy to ${environmentLabels[copyToEnvironment.key]}`}
                onClick={handleCopyRule}
              />
            )}
            <OverflowIconMenuItem icon={Delete} itemText="Delete" onClick={handleRemoveRule} />
          </OverflowMenu>
        }
        hasErrors={formInvalid}
        heading={newRule ? 'New Rule' : assignedKey}
        label="Rule key"
      />
      <ExpandableTile onClick={toggleExpanded} expanded={expanded}>
        <TileAboveTheFoldContent>
          <div className={styles.above}>
            <RuleSummary
              conditions={summary.conditions}
              segments={segmentsById}
              serveFractional={summary.serveFractional}
              serveVariationId={summary.serveVariationId}
              variations={variations}
            />
            {expanded && (
              <Button
                kind="ghost"
                size="sm"
                className={styles.cancelButton}
                onClick={handleCancelEdit}
                disabled={!expanded}
              >
                Cancel edit
              </Button>
            )}
          </div>
          <CircleBadge label={String(orderPosition + 1)} className={styles.orderPosition} />
        </TileAboveTheFoldContent>
        <TileBelowTheFoldContent>
          <Layer>
            <Stack
              gap={5}
              className={styles.conditions}
              as="fieldset"
              onInvalid={handleInvalid}
              onChange={handleFieldsetChange}
              onBlur={handleBlur}
            >
              <RuleKeyInput ruleId={id} newRule={newRule} defaultValue={assignedKey} />
              <Divider />
              <span className={classNames('cds--label', styles.label)}>Conditions</span>
              {conditions.map((condition, index) => {
                const standardConditional = index ? RuleConditional.And : RuleConditional.If;

                if (condition.type === RuleConditionType.Context) {
                  return (
                    <ContextRuleCondition
                      id={condition.id}
                      attribute={condition.attribute}
                      conditional={standardConditional}
                      context={condition.context}
                      key={condition.id}
                      onRemove={handleRemoveCondition}
                      operator={condition.operator}
                      position={index}
                      ruleId={id}
                      values={condition.values}
                      valuesType={condition.valuesType}
                    />
                  );
                }
                if (condition.type === RuleConditionType.Segment) {
                  return (
                    <SegmentRuleCondition
                      conditional={index ? SegmentRuleConditional.AndContext : SegmentRuleConditional.IfContext}
                      id={condition.id}
                      key={condition.id}
                      onRemove={handleRemoveCondition}
                      operator={condition.operator}
                      position={index}
                      ruleId={id}
                      segmentId={condition.segmentId}
                      segments={segments}
                    />
                  );
                }

                return (
                  <TimeRuleCondition
                    conditional={standardConditional}
                    endDate={condition.endDate}
                    endDateTimeZone={condition.endDateTimeZone}
                    id={condition.id}
                    key={condition.id}
                    onRemove={handleRemoveCondition}
                    operator={condition.operator}
                    ruleId={id}
                    startDate={condition.startDate}
                    startDateTimeZone={condition.startDateTimeZone}
                  />
                );
              })}
              {!conditions.length
                ? 'This rule has no conditions yet. Add one or more conditions to define when this rule applies.'
                : null}
              <MenuButton label="Add condition" menuAlignment="bottom-end" kind="tertiary">
                <MenuItem label="Context condition" onClick={handleAddContextCondition} />
                <MenuItem label="Segment condition" onClick={handleAddSegmentCondition} />
                <MenuItem label="Time condition" onClick={handleAddTimeCondition} />
              </MenuButton>
              <Divider />
              <RuleServeSelect
                variationId={serveVariationId}
                onChange={handleRuleServeChange}
                variations={variations}
                fractionalId={serveFractional?.id}
              />
              {serveType === RuleServeType.Fractional ? (
                <WeightRollout
                  varValue={serveFractional?.var}
                  weights={serveFractional?.weights}
                  variations={variations}
                  ruleOrderPosition={orderPosition}
                />
              ) : null}
              <input type="hidden" name="serveType" value={serveType} />
              <input
                type="hidden"
                name={`${id}-fractionalType`}
                value={serveFractional?.type ?? FractionalType.Contextual}
              />
            </Stack>
          </Layer>
        </TileBelowTheFoldContent>
      </ExpandableTile>
    </div>
  );
}
