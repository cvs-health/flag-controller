// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { vi } from 'vitest';

import createServices from 'utils/createServices.js';
import type { MockedMethods } from '../types/tests.js';
import { createMockWithTransaction, createRepositoryMocks } from './mockRepositories.js';

function mockService<R extends object>(repository: R): MockedMethods<R> {
  const out = {} as MockedMethods<R>;

  for (const key of Object.keys(repository) as Array<keyof MockedMethods<R>>) {
    out[key] = vi.fn() as MockedMethods<R>[typeof key];
  }

  return out;
}

const repositoryMocks = createRepositoryMocks();
const noopWithTransaction = createMockWithTransaction(repositoryMocks);

export const createServiceMocks = () => {
  const services = createServices(repositoryMocks, noopWithTransaction);

  return {
    applicationsService: mockService(services.applicationsService),
    authorizationService: mockService(services.authorizationService),
    environmentsService: mockService(services.environmentsService),
    featureFlagService: mockService(services.featureFlagService),
    flagEnvironmentsService: mockService(services.flagEnvironmentsService),
    flagdService: mockService(services.flagdService),
    logsService: mockService(services.logsService),
    organizationsService: mockService(services.organizationsService),
    rulesService: mockService(services.rulesService),
    segmentsService: mockService(services.segmentsService),
    teamsService: mockService(services.teamsService),
    usersService: mockService(services.usersService),
    variationsService: mockService(services.variationsService),
  };
};

type ServiceMocks = ReturnType<typeof createServiceMocks>;

let singleton: ServiceMocks | null = null;

export function getMockServices(): ServiceMocks {
  if (!singleton) singleton = createServiceMocks();
  return singleton;
}
