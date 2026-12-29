// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import { members, organizations } from 'db/schema/auth.js';

export type OrganizationSelect = typeof organizations.$inferSelect;
export type OrganizationsRepository = ReturnType<typeof createOrganizationsRepository>;

function createOrganizationsRepository(db: NodePgDatabase) {
  return {
    getBySlug: async (slug: string) => {
      const [organization = null] = await db
        .select({ id: organizations.id, name: organizations.name })
        .from(organizations)
        .where(eq(organizations.slug, slug))
        .limit(1);

      return organization;
    },
    /** Adds the user as a `member`, unless they already belong to the organization. */
    addMember: async (organizationId: string, userId: string) => {
      const [existing] = await db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.organizationId, organizationId), eq(members.userId, userId)))
        .limit(1);

      if (!existing) {
        await db
          .insert(members)
          .values({ id: nanoid(), organizationId, userId, role: 'member', createdAt: new Date() });
      }
    },
  };
}

export default createOrganizationsRepository;
