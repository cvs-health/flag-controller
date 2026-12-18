// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FastifyInstance } from 'fastify';
import type { FromSchema } from 'json-schema-to-ts';

import { featureFlagSchema } from 'schemas/featureFlags.js';

const paramsSchema = {
  type: 'object',
  properties: {
    featureFlagId: { type: 'string' },
  },
  required: ['featureFlagId'],
} as const;

const bodySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    description: { type: 'string' },
    key: { type: 'string' },
    targetApplicationId: { type: 'string' },
  },
  required: ['targetApplicationId', 'key', 'description'],
} as const;

const schema = {
  description: 'Copies a feature flag',
  params: paramsSchema,
  body: bodySchema,
  response: {
    201: featureFlagSchema,
  },
  tags: ['feature-flags'],
} as const;

async function postCopyFeatureFlag(fastify: FastifyInstance) {
  fastify.post<{
    Body: FromSchema<typeof bodySchema>;
    Params: FromSchema<typeof paramsSchema>;
  }>('/feature-flags/:featureFlagId/copy', { schema }, async (request, reply) => {
    const result = await fastify.services.featureFlagService.duplicateFeatureFlag(
      request.params.featureFlagId,
      request.body,
      request.user.id,
    );

    return reply.code(201).send(result);
  });
}

export default postCopyFeatureFlag;
