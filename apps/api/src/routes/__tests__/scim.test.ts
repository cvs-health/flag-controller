// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';

import build from 'test/app.js';

const mocks = vi.hoisted(() => ({ handler: vi.fn<(request: Request) => Promise<Response>>() }));

vi.mock('../../auth.js', () => ({ auth: { handler: mocks.handler } }));

const scimUserId = '6b1f9c2e-4d8a-4f3b-9e7c-2a5d8f1b3c90';
const authorization = 'Bearer scim-test-token';
const scimHeaders = { 'content-type': 'application/scim+json', authorization };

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

      const response = await build().inject({
        method,
        url: `/api/auth/scim/v2/Users/${scimUserId}`,
        headers: scimHeaders,
        payload: JSON.stringify(body),
      });

      const forwarded = mocks.handler.mock.calls[0]?.[0];
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ id: scimUserId, active: false });
      expect(forwarded?.method).toBe(method);
      expect(forwarded?.headers.get('content-type')).toBe('application/scim+json');
      expect(await forwarded?.json()).toEqual(body);
    },
  );

  it.each(['application/scim+json', 'application/json'])(
    'forwards a DELETE that sends %s without a body',
    async (contentType) => {
      mocks.handler.mockResolvedValue(new Response(null, { status: 204 }));

      const response = await build().inject({
        method: 'DELETE',
        url: `/api/auth/scim/v2/Users/${scimUserId}`,
        headers: { 'content-type': contentType, authorization },
      });

      expect(response.statusCode).toBe(204);
      expect(mocks.handler.mock.calls[0]?.[0].method).toBe('DELETE');
    },
  );

  it.each(['application/scim+json', 'application/json'])(
    'answers malformed %s with 400 before it reaches Better Auth',
    async (contentType) => {
      const response = await build().inject({
        method: 'PUT',
        url: `/api/auth/scim/v2/Users/${scimUserId}`,
        headers: { 'content-type': contentType, authorization },
        payload: '{"userName": ',
      });

      expect(response.statusCode).toBe(400);
      expect(mocks.handler).not.toHaveBeenCalled();
    },
  );

  it('does not forward other methods outside /api/auth/scim', async () => {
    const response = await build().inject({
      method: 'PUT',
      url: '/api/auth/session',
      headers: scimHeaders,
      payload: '{}',
    });

    expect(response.statusCode).toBe(404);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
});
