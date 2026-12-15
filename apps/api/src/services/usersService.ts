// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ActionType, SubjectType } from 'shared-types';

import buildListResult from 'utils/buildListResult.js';
import type { ServiceDependencies, ServiceListParams } from '../types/services.js';
import type { users } from 'db/schema/auth.js';
import type { ListUsersFilters } from 'repositories/usersRepository.js';

export type UsersService = ReturnType<typeof createUsersService>;

function createUsersService({ repositories }: ServiceDependencies<'usersService'>) {
  return {
    listUsers: async (params: ServiceListParams<typeof users.$inferSelect, ListUsersFilters>) => {
      const [usersResult, countResult] = await Promise.all([
        repositories.usersRepository.list({
          filters: params.filters,
          pagination: {
            limit: params.pagination.rows,
            offset: (params.pagination.page - 1) * params.pagination.rows,
          },
          sort: {
            direction: params.sort.direction,
            field: params.sort.field,
          },
        }),
        repositories.usersRepository.count(params.filters ? { filters: params.filters } : undefined),
      ]);

      return buildListResult(usersResult, countResult, { page: params.pagination.page, rows: params.pagination.rows });
    },
    /** The IdP subject is the only key sign-in and provisioning match accounts on, never the email. */
    findByExternalId: (externalId: string) => repositories.usersRepository.findByExternalId(externalId),
    setExternalId: (userId: string, externalId: string) =>
      repositories.usersRepository.setExternalId(userId, externalId),
    isDeactivated: (userId: string) => repositories.usersRepository.isDeactivated(userId),
    logProvisioned: (user: { id: string; email: string }, actorId: string) =>
      repositories.logsRepository.create({
        action: ActionType.Create,
        actorId,
        applicationId: null,
        newData: { email: user.email },
        oldData: null,
        subjectId: user.id,
        subjectKey: user.email,
        subjectType: SubjectType.User,
      }),
    /** Deactivates rather than deletes, because audit rows point at the user. Audits only a real change. */
    setActive: async (userId: string, active: boolean, actorId: string) => {
      const user = await repositories.usersRepository.setDeactivated(userId, !active);
      if (!user) {
        return;
      }

      await repositories.logsRepository.create({
        action: active ? ActionType.Enable : ActionType.Disable,
        actorId,
        applicationId: null,
        newData: { active },
        oldData: { active: !active },
        subjectId: user.id,
        subjectKey: user.email,
        subjectType: SubjectType.User,
      });
    },
  };
}

export default createUsersService;
