// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { FastifyInstance } from 'fastify';

import authHandler from 'utils/authHandler.js';

/** SCIM writes, including the PUT, PATCH and DELETE that no other /api/auth/* route accepts. */
async function scimRoutes(fastify: FastifyInstance) {
  // SCIM clients send application/scim+json or application/json. A DELETE may carry the header with no body.
  // Registered in this plugin's scope, so other routes keep Fastify's default JSON parser.
  fastify.addContentTypeParser(
    ['application/scim+json', 'application/json'],
    { parseAs: 'string' },
    (request, body, done) => {
      const text = body.toString();
      if (text === '') {
        return done(null, undefined);
      }
      fastify.getDefaultJsonParser('error', 'error')(request, text, done);
    },
  );

  fastify.route({
    method: ['POST', 'PUT', 'PATCH', 'DELETE'],
    url: '/api/auth/scim/*',
    handler: (request, reply) => authHandler(fastify, request, reply),
  });
}

export default scimRoutes;
