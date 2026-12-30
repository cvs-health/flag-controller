// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { createHash, timingSafeEqual } from 'node:crypto';
import AjvCompiler from '@fastify/ajv-compiler';
import type { AnySchema } from 'ajv';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FromSchema } from 'json-schema-to-ts';

import { NotFoundError, UnauthorizedError } from '../../../errors/AppError.js';
import { problemSchema } from '../../../schemas/responses.js';
import { SyncResult, SyncSkipReason } from '../../../services/applicationsService.js';
import { getAuthConfig } from '../../../utils/getAuthConfig.js';

const MAX_APPLICATIONS = 10_000;
const BODY_LIMIT = 5 * 1024 * 1024;
const MAX_ID_LENGTH = 255;
// Postgres text can't hold NUL.
const STORABLE = '^[^\\u0000]*$';
const NON_BLANK_STORABLE = '^[^\\u0000]*[^\\s\\u0000][^\\u0000]*$';

const bodySchema = {
  type: 'object',
  properties: {
    source: { type: 'string', pattern: '^[a-z0-9-]+$', maxLength: 64, description: 'Names the sender in audit rows' },
    applications: {
      type: 'array',
      maxItems: MAX_APPLICATIONS,
      items: {
        type: 'object',
        properties: {
          externalId: { type: 'string', maxLength: MAX_ID_LENGTH, pattern: NON_BLANK_STORABLE },
          // Checked per row, so an invalid name skips only its row.
          name: { type: 'string' },
          teamExternalId: {
            type: 'string',
            maxLength: MAX_ID_LENGTH,
            pattern: NON_BLANK_STORABLE,
            description: "The owning team's external_id",
          },
          description: { type: 'string', nullable: true, pattern: STORABLE },
        },
        required: ['externalId', 'name', 'teamExternalId'],
        additionalProperties: false,
      },
    },
  },
  required: ['source', 'applications'],
  additionalProperties: false,
} as const;

const querystringSchema = {
  type: 'object',
  properties: {
    dryRun: { type: 'string', enum: ['true', 'false'], description: 'Return the result and write nothing' },
  },
  additionalProperties: false,
} as const;

const countSchema = { type: 'integer' } as const;

const schema = {
  description:
    'Creates applications and moves them between teams to match a registry, matched on externalId. Never renames or deletes. Needs IDENTITY_APPLICATIONS_MODE=external and the SYNC_BEARER_TOKEN.',
  body: bodySchema,
  querystring: querystringSchema,
  response: {
    200: {
      type: 'object',
      properties: {
        dryRun: { type: 'boolean' },
        counts: {
          type: 'object',
          properties: { created: countSchema, updated: countSchema, unchanged: countSchema, skipped: countSchema },
          required: ['created', 'updated', 'unchanged', 'skipped'],
        },
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              externalId: { type: 'string' },
              result: { type: 'string', enum: Object.values(SyncResult) },
              reason: { type: 'string', enum: Object.values(SyncSkipReason) },
            },
            required: ['externalId', 'result'],
          },
        },
      },
      required: ['dryRun', 'counts', 'results'],
    },
    400: problemSchema,
    401: problemSchema,
    404: problemSchema,
    409: problemSchema,
    413: problemSchema,
  },
  tags: ['sync'],
};

const digest = (value: string) => createHash('sha256').update(value).digest();

// Runs before the body is parsed, so a caller without the token can't make the server read 5 MB.
async function checkSyncToken(request: FastifyRequest) {
  const token = getAuthConfig().syncToken;

  if (!token) {
    throw new NotFoundError({
      message: 'Sync refused: SYNC_BEARER_TOKEN is not set',
      detail: 'The requested resource does not exist.',
    });
  }

  const sent = request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1] ?? '';

  // Hashing first gives timingSafeEqual equal lengths, so the comparison doesn't leak the token's length.
  if (!timingSafeEqual(digest(sent), digest(token))) {
    throw new UnauthorizedError({ context: { url: request.url } });
  }
}

async function putSyncApplications(fastify: FastifyInstance) {
  // Refuses what the default compiler would coerce or strip, such as a `source` of 123 or an unknown field.
  const validatorCompiler = AjvCompiler()(fastify.getSchemas() as Record<string, AnySchema>, {
    customOptions: { coerceTypes: false, removeAdditional: false },
  });

  fastify.put<{ Body: FromSchema<typeof bodySchema>; Querystring: FromSchema<typeof querystringSchema> }>(
    '/sync/applications',
    {
      schema,
      bodyLimit: BODY_LIMIT,
      onRequest: checkSyncToken,
      validatorCompiler,
    },
    async (request) =>
      fastify.services.applicationsService.syncApplications({
        ...request.body,
        dryRun: request.query.dryRun === 'true',
      }),
  );
}

export default putSyncApplications;
