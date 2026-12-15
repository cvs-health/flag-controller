// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import build from '../app.js';

const mocks = vi.hoisted(() => ({ handler: vi.fn() }));

vi.mock('../auth.js', () => ({ auth: { handler: mocks.handler } }));

const scimUserId = '6b1f9c2e-4d8a-4f3b-9e7c-2a5d8f1b3c90';
const scimHeaders = {
  'content-type': 'application/scim+json',
  authorization: 'Bearer scim-test-token',
};

let app: Awaited<ReturnType<typeof build>>;

function inject(options: InjectOptions) {
  return app.inject(options);
}

// One app per file: closing it ends the shared database pool.
beforeAll(async () => {
  app = await build({ logger: false });
});

beforeEach(() => {
  mocks.handler.mockReset();
});

afterAll(async () => {
  await app.close();
});

describe('SCIM passthrough', () => {
  it.each(['POST', 'PUT', 'PATCH'] as const)(
    'forwards a %s with an application/scim+json body to Better Auth',
    async (method) => {
      const body = {
        schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'],
        Operations: [{ op: 'replace', path: 'active', value: false }],
      };
      mocks.handler.mockResolvedValue(
        new Response(JSON.stringify({ id: scimUserId, active: false }), {
          status: 200,
          headers: { 'content-type': 'application/scim+json' },
        }),
      );

      const response = await inject({
        method,
        url: `/api/auth/scim/v2/Users/${scimUserId}`,
        headers: scimHeaders,
        payload: JSON.stringify(body),
      });

      const forwarded: Request = mocks.handler.mock.calls[0][0];
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ id: scimUserId, active: false });
      expect(forwarded.method).toBe(method);
      expect(forwarded.headers.get('content-type')).toBe('application/scim+json');
      expect(await forwarded.json()).toEqual(body);
    },
  );

  it('forwards a DELETE that sends the SCIM content type without a body', async () => {
    mocks.handler.mockResolvedValue(new Response(null, { status: 204 }));

    const response = await inject({
      method: 'DELETE',
      url: `/api/auth/scim/v2/Users/${scimUserId}`,
      headers: scimHeaders,
    });

    expect(response.statusCode).toBe(204);
    expect(mocks.handler.mock.calls[0][0].method).toBe('DELETE');
  });

  it('answers malformed SCIM JSON with 400 before it reaches Better Auth', async () => {
    const response = await inject({
      method: 'PUT',
      url: `/api/auth/scim/v2/Users/${scimUserId}`,
      headers: scimHeaders,
      payload: '{"userName": ',
    });

    expect(response.statusCode).toBe(400);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it('does not forward other methods outside /api/auth/scim', async () => {
    const response = await inject({ method: 'PUT', url: '/api/auth/session', headers: scimHeaders, payload: '{}' });

    expect(response.statusCode).toBe(404);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
});
