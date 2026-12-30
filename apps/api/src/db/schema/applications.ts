// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { nanoid } from 'nanoid';
import { teams } from './auth.js';

export const applications = pgTable('applications', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => nanoid()),
  name: text('name').notNull().unique(),
  description: text('description'),
  /** Set by the bulk sync, which matches applications on it. */
  externalId: text('external_id').unique(),
  teamId: text('team_id')
    .notNull()
    .references(() => teams.id),
  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
  deletedAt: timestamp('deleted_at', {
    withTimezone: true,
  }),
  updatedAt: timestamp('updated_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});
