// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FastifyInstance } from 'fastify';
import type { FromSchema } from 'json-schema-to-ts';

import { featureFlagSchema } from 'schemas/featureFlags.js';

const paramsSchema = {
  type: 'object',
  properties: {
    ruleId: { type: 'string' },
  },
  required: ['ruleId'],
} as const;

const bodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    newRuleKey: { type: 'string' },
    toEnvironmentId: { type: 'string' },
  },
  required: ['toEnvironmentId', 'newRuleKey'],
} as const;

const schema = {
  description: 'Copies a rule to an environment',
  params: paramsSchema,
  body: bodySchema,
  response: {
    201: featureFlagSchema,
  },
  tags: ['rules'],
} as const;

async function postCopyRule(fastify: FastifyInstance) {
  fastify.post<{
    Body: FromSchema<typeof bodySchema>;
    Params: FromSchema<typeof paramsSchema>;
  }>('/rules/:ruleId/copy', { schema }, async (request, reply) => {
    console.log('post copy rule', request.params.ruleId, request.body);
    const result = await fastify.services.rulesService.duplicateRule(
      {
        existingRuleId: request.params.ruleId,
        newRuleKey: request.body.newRuleKey,
        toEnvironmentId: request.body.toEnvironmentId,
      },
      request.user.id,
    );

    return reply.code(201).send(result);
  });
}

export default postCopyRule;
