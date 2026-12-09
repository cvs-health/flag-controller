// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useState } from 'react';
import type { FlagVariationsTableColumns } from 'shared-types';

import type { Environment } from '../../typings/environments';
import { CopyRuleModal, type RuleToCopy } from '../CopyRuleModal/CopyRuleModal';
import { DuplicateRuleKeyModal } from '../DuplicateRuleKeyModal/DuplicateRuleKeyModal';

interface CopyFeatureFlagRuleProps {
  environment: Environment;
  existingRule: RuleToCopy;
  onClose: () => void;
  onSuccess: () => void;
  segments: Map<string, string>;
  variations: FlagVariationsTableColumns[];
}

export function CopyFeatureFlagRule({
  environment,
  existingRule,
  onClose,
  onSuccess,
  segments,
  variations,
}: CopyFeatureFlagRuleProps) {
  const [duplicateKey, setDuplicateKey] = useState<string | null>(null);

  if (duplicateKey !== null) {
    return (
      <DuplicateRuleKeyModal
        environment={environment}
        existingRule={existingRule}
        onClose={onClose}
        onSuccess={onSuccess}
        open
        ruleKey={duplicateKey}
      />
    );
  }

  return (
    <CopyRuleModal
      environment={environment}
      existingRule={existingRule}
      onClose={onClose}
      onDuplicateKey={setDuplicateKey}
      onSuccess={onSuccess}
      open
      segments={segments}
      variations={variations}
    />
  );
}
