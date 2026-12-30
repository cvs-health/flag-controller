// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ErrorCode } from 'shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import build from 'test/app.js';
import { mockServices } from 'test/testUtils.js';
import { ApplicationsModeLocalError } from '../../../../errors/AppError.js';
import { initializeAuthConfig } from '../../../../utils/getAuthConfig.js';

const token = 'vJ7kQ2mN9pR4sT1wX6yZ3aB8cD5eF0gH2iK7lM4nO9pQ';
const body = {
  source: 'app-registry',
  applications: [{ externalId: 'A-1', name: 'checkout-web', teamExternalId: '4182', description: 'Checkout' }],
};
const response = { dryRun: false, counts: { created: 1, updated: 0, unchanged: 0, skipped: 0 }, results: [] };
const withRow = (fields: object) => ({ ...body, applications: [{ ...body.applications[0], ...fields }] });

async function put(options: { auth?: string; url?: string; payload?: unknown } = {}) {
  const app = build();
  const result = await app.inject({
    method: 'PUT',
    url: options.url ?? '/sync/applications',
    payload: (options.payload ?? body) as object,
    headers: options.auth === undefined ? { authorization: `Bearer ${token}` } : { authorization: options.auth },
  });

  await app.close();
  return result;
}

describe('put /sync/applications', () => {
  beforeEach(async () => {
    vi.stubEnv('SYNC_BEARER_TOKEN', token);
    await initializeAuthConfig();
    vi.mocked(mockServices.applicationsService.syncApplications).mockResolvedValue(response);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await initializeAuthConfig();
  });

  it.each([
    [false, ''],
    [false, '?dryRun=false'],
    [true, '?dryRun=true'],
  ])('syncs with the right token, dryRun %s for %j', async (dryRun, query) => {
    const result = await put({ url: `/sync/applications${query}` });

    expect(result.statusCode).toBe(200);
    expect(result.json()).toEqual(response);
    expect(mockServices.applicationsService.syncApplications).toHaveBeenCalledExactlyOnceWith({ ...body, dryRun });
  });

  it('accepts the scheme in any case', async () => {
    expect((await put({ auth: `bearer ${token}` })).statusCode).toBe(200);
  });

  it.each([
    ['a wrong token', 'Bearer wrong-token'],
    ['no token', ''],
    ['another scheme', `Basic ${token}`],
  ])('refuses %s with 401 and writes nothing', async (_, auth) => {
    const result = await put({ auth });

    expect(result.statusCode).toBe(401);
    expect(result.json()).toMatchObject({ code: ErrorCode.Unauthorized });
    expect(mockServices.applicationsService.syncApplications).not.toHaveBeenCalled();
  });

  it('answers 404 and writes nothing when SYNC_BEARER_TOKEN is not set', async () => {
    vi.stubEnv('SYNC_BEARER_TOKEN', '');
    await initializeAuthConfig();

    const result = await put();

    expect(result.statusCode).toBe(404);
    expect(mockServices.applicationsService.syncApplications).not.toHaveBeenCalled();
  });

  it('answers 409 APPLICATIONS_MODE_LOCAL when the service refuses', async () => {
    vi.mocked(mockServices.applicationsService.syncApplications).mockRejectedValue(
      new ApplicationsModeLocalError({ message: 'local' }),
    );

    const result = await put();

    expect(result.statusCode).toBe(409);
    expect(result.json()).toMatchObject({ code: ErrorCode.ApplicationsModeLocal });
  });

  it.each([
    ['an invalid source', { ...body, source: 'App Registry' }],
    ['a number as the source', { ...body, source: 123 }],
    ['a boolean as the source', { ...body, source: true }],
    ['more than 10,000 applications', { ...body, applications: Array(10_001).fill(body.applications[0]) }],
    ['a row without a team', { ...body, applications: [{ externalId: 'A-1', name: 'checkout-web' }] }],
    ['an unknown field', { ...body, owner: 'payments' }],
    ['an unknown row field', withRow({ owner: 'payments' })],
    ['a blank externalId', withRow({ externalId: ' ' })],
    ['a blank teamExternalId', withRow({ teamExternalId: '' })],
    ['an externalId over 255 characters', withRow({ externalId: 'a'.repeat(256) })],
    ['a NUL in an externalId', withRow({ externalId: 'A-\u0000' })],
    ['a NUL in a description', withRow({ description: 'Check\u0000out' })],
    ['a source over 64 characters', { ...body, source: 'a'.repeat(65) }],
  ])('refuses %s with 400', async (_, payload) => {
    const result = await put({ payload });

    expect(result.statusCode).toBe(400);
    expect(mockServices.applicationsService.syncApplications).not.toHaveBeenCalled();
  });

  it.each(['dryRun=1', 'dryRun=yes', 'dry=true'])('refuses the query %s with 400', async (query) => {
    const result = await put({ url: `/sync/applications?${query}` });

    expect(result.statusCode).toBe(400);
    expect(mockServices.applicationsService.syncApplications).not.toHaveBeenCalled();
  });

  it('refuses a body over 5 MB with 413', async () => {
    const result = await put({ payload: { ...body, padding: 'x'.repeat(5 * 1024 * 1024) } });

    expect(result.statusCode).toBe(413);
    expect(result.json()).toMatchObject({ code: ErrorCode.PayloadTooLarge });
    expect(mockServices.applicationsService.syncApplications).not.toHaveBeenCalled();
  });
});
