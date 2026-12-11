// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FastifyInstance } from 'fastify';
import type { FromSchema } from 'json-schema-to-ts';

import type { PreSerializedFromSchema } from '../../../../types/preSerializedFromSchema.js';
import { segmentFlagTargetCountsSchema } from 'schemas/segments.js';

const paramsSchema = {
  type: 'object',
  properties: {
    segmentId: { type: 'string' },
  },
  required: ['segmentId'],
} as const;
const schema = {
  description: 'Gets the number of flags targeting a segment in each environment',
  response: {
    200: segmentFlagTargetCountsSchema,
  },
  params: paramsSchema,
  tags: ['segments'],
} as const;

async function getSegmentFlagTargetCounts(fastify: FastifyInstance) {
  fastify.get<{
    Params: FromSchema<typeof paramsSchema>;
    Reply: PreSerializedFromSchema<(typeof schema.response)[200]>;
  }>('/segments/:segmentId/flag-target-counts', { schema }, async (request, reply) => {
    const result = await fastify.services.segmentsService.getSegmentFlagTargetCounts(request.params.segmentId);

    reply.code(200).send(result);
  });
}

export default getSegmentFlagTargetCounts;
