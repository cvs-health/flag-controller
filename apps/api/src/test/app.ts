// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import Fastify from 'fastify';

import flagdSchema from 'schemas/flagd.json' with { type: 'json' };
import targetingSchema from 'schemas/targeting.json' with { type: 'json' };
import registerAllRoutes from 'utils/registerAllRoutes.js';
import checkSession from '../hooks/checkSession.js';
import { handleRouteError } from '../utils/errorHandler.js';
import { getMockRepositories } from './mockRepositories.js';
import { getMockServices } from './mockServices.js';
import drizzlePlugin from './plugins/drizzle.js';
import repositoriesPlugin, { type TestRepositories } from './plugins/repositories.js';
import servicesPlugin, { type TestServices } from './plugins/services.js';

export interface Configuration<D> {
  drizzle: D;
  repositories?: TestRepositories;
  services?: TestServices;
}

function build<D extends unknown[]>(configuration: Partial<Configuration<D>> = {}) {
  const fastify = Fastify();

  fastify.addSchema(flagdSchema);
  fastify.addSchema(targetingSchema);
  fastify.addHook('preHandler', checkSession);

  fastify.register(drizzlePlugin(configuration.drizzle));

  // Set up default repositories and services, allowing overrides
  const defaultRepositories = getMockRepositories();
  const defaultServices = getMockServices();

  const repositories: TestRepositories = {
    applicationsRepository:
      configuration.repositories?.applicationsRepository ?? defaultRepositories.applicationsRepository,
    environmentsRepository:
      configuration.repositories?.environmentsRepository ?? defaultRepositories.environmentsRepository,
    featureFlagsRepository:
      configuration.repositories?.featureFlagsRepository ?? defaultRepositories.featureFlagsRepository,
    flagEnvironmentsRepository:
      configuration.repositories?.flagEnvironmentsRepository ?? defaultRepositories.flagEnvironmentsRepository,
    flagVariationsRepository:
      configuration.repositories?.flagVariationsRepository ?? defaultRepositories.flagVariationsRepository,
    fractionalsRepository:
      configuration.repositories?.fractionalsRepository ?? defaultRepositories.fractionalsRepository,
    logsRepository: configuration.repositories?.logsRepository ?? defaultRepositories.logsRepository,
    organizationsRepository:
      configuration.repositories?.organizationsRepository ?? defaultRepositories.organizationsRepository,
    rulesRepository: configuration.repositories?.rulesRepository ?? defaultRepositories.rulesRepository,
    segmentsRepository: configuration.repositories?.segmentsRepository ?? defaultRepositories.segmentsRepository,
    teamsRepository: configuration.repositories?.teamsRepository ?? defaultRepositories.teamsRepository,
    usersRepository: configuration.repositories?.usersRepository ?? defaultRepositories.usersRepository,
  };

  const services: TestServices = {
    applicationsService: configuration.services?.applicationsService ?? defaultServices.applicationsService,
    environmentsService: configuration.services?.environmentsService ?? defaultServices.environmentsService,
    featureFlagService: configuration.services?.featureFlagService ?? defaultServices.featureFlagService,
    flagEnvironmentsService: configuration.services?.flagEnvironmentsService ?? defaultServices.flagEnvironmentsService,
    flagdService: configuration.services?.flagdService ?? defaultServices.flagdService,
    logsService: configuration.services?.logsService ?? defaultServices.logsService,
    organizationsService: configuration.services?.organizationsService ?? defaultServices.organizationsService,
    rulesService: configuration.services?.rulesService ?? defaultServices.rulesService,
    segmentsService: configuration.services?.segmentsService ?? defaultServices.segmentsService,
    teamsService: configuration.services?.teamsService ?? defaultServices.teamsService,
    usersService: configuration.services?.usersService ?? defaultServices.usersService,
    variationsService: configuration.services?.variationsService ?? defaultServices.variationsService,
  };

  fastify.register(repositoriesPlugin(repositories));
  fastify.register(servicesPlugin(services));

  // Register global error handler
  fastify.setErrorHandler(handleRouteError);

  registerAllRoutes(fastify);

  return fastify;
}

export default build;
