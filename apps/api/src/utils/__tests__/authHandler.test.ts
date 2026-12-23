// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { ErrorCode, type IdentityModes, LOCAL_IDENTITY_MODES, PROBLEM_CONTENT_TYPE } from 'shared-types';
import { IdentityManagedError } from '../../errors/AppError.js';
import authHandler from '../authHandler.js';

const mocks = vi.hoisted(() => ({
  handler: vi.fn(),
  modes: {} as Partial<IdentityModes>,
}));

vi.mock('../getAuthConfig.js', () => ({
  getAuthConfig: () => ({ identity: { modes: { ...LOCAL_IDENTITY_MODES, ...mocks.modes } } }),
}));

vi.mock('../../auth.js', () => ({
  auth: {
    handler: mocks.handler,
  },
}));

describe('authHandler', () => {
  afterEach(() => {
    mocks.modes = {};
  });

  it('handles the request', async () => {
    mocks.handler.mockResolvedValue({
      status: 200,
      headers: new Headers(),
      body: null,
    });
    const fastify = Fastify();
    const request = {
      url: '/api/auth/session',
      method: 'POST',
      headers: { host: 'localhost:3001' },
      body: { username: 'test', password: 'password' },
    };
    const reply = {
      status: vi.fn(),
      header: vi.fn(),
      send: vi.fn(),
    };

    // @ts-expect-error We don't need the entire request
    await authHandler(fastify, request, reply);

    expect(reply.status).toHaveBeenCalledExactlyOnceWith(200);
    expect(reply.send).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('handles an authentication error', async () => {
    mocks.handler.mockImplementation(() => {
      throw new Error('Authentication failed');
    });
    const fastify = Fastify();
    const request = {
      id: 'req-1',
      url: '/api/auth/session',
      method: 'POST',
      headers: { host: 'localhost:3001' },
      body: { username: 'test', password: 'password' },
    };
    const reply = {
      code: vi.fn(),
      type: vi.fn(),
      status: vi.fn(),
      header: vi.fn(),
      send: vi.fn(),
    };
    reply.code.mockReturnValue(reply);
    reply.type.mockReturnValue(reply);

    // @ts-expect-error We don't need the entire request
    await authHandler(fastify, request, reply);

    expect(reply.code).toHaveBeenCalledExactlyOnceWith(500);
    expect(reply.type).toHaveBeenCalledExactlyOnceWith(PROBLEM_CONTENT_TYPE);
    expect(reply.send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ status: 500, code: ErrorCode.Internal, instance: 'req-1' }),
    );
    expect(JSON.stringify(reply.send.mock.calls[0]?.[0])).not.toContain('Authentication failed');
  });

  it('refuses a Better Auth write the identity provider owns, before Better Auth sees it', async () => {
    mocks.modes = { teams: 'external' };
    mocks.handler.mockClear();
    const request = { url: '/api/auth/organization/create-team/', method: 'POST', headers: { host: 'localhost:3001' } };

    // @ts-expect-error We don't need the entire request
    await expect(authHandler(Fastify(), request, {})).rejects.toBeInstanceOf(IdentityManagedError);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it('passes through a Better Auth write to an entity Flag Controller still owns', async () => {
    mocks.modes = { users: 'external' };
    mocks.handler.mockResolvedValue(new Response(null, { status: 200 }));
    const request = { url: '/api/auth/organization/create-team', method: 'POST', headers: { host: 'localhost:3001' } };
    const reply = { status: vi.fn(), header: vi.fn(), send: vi.fn() };

    // @ts-expect-error We don't need the entire request
    await authHandler(Fastify(), request, reply);

    expect(mocks.handler).toHaveBeenCalledOnce();
  });
});
