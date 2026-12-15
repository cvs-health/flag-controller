// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

// Tables for the Better Auth SCIM plugin (@better-auth/scim). Field names and constraints follow the plugin's schema.

import { boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import { users } from './auth.js';

export const scimConnectionBindings = pgTable(
  'scim_connection_bindings',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    connectionKey: text('connection_key').notNull().unique(),
    provisioningDomainId: text('provisioning_domain_id').notNull(),
    createdAt: timestamp('created_at').notNull(),
    decommissionedAt: timestamp('decommissioned_at'),
    decommissionStatus: text('decommission_status').default('active').notNull(),
    decommissionCursorUserId: text('decommission_cursor_user_id'),
    decommissionReconciledUserCount: integer('decommission_reconciled_user_count').default(0).notNull(),
    decommissionBatchCount: integer('decommission_batch_count').default(0).notNull(),
    decommissionRevision: integer('decommission_revision').default(0).notNull(),
    decommissionCompletedAt: timestamp('decommission_completed_at'),
    decommissionLeaseId: text('decommission_lease_id'),
    decommissionLeaseExpiresAt: timestamp('decommission_lease_expires_at'),
  },
  (table) => [index('scim_connection_bindings_connection_id_idx').on(table.connectionId)],
);

export const scimIdentityTombstones = pgTable(
  'scim_identity_tombstones',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    provisioningDomainId: text('provisioning_domain_id').notNull(),
    externalId: text('external_id').notNull(),
    externalIdKey: text('external_id_key').notNull().unique(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    profile: text('profile').notNull(),
    deletedAt: timestamp('deleted_at').notNull(),
  },
  (table) => [
    index('scim_identity_tombstones_connection_id_idx').on(table.connectionId),
    index('scim_identity_tombstones_provisioning_domain_id_idx').on(table.provisioningDomainId),
    index('scim_identity_tombstones_user_id_idx').on(table.userId),
  ],
);

export const scimSubjects = pgTable(
  'scim_subjects',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull()
      .unique(),
    profileSourceId: text('profile_source_id'),
    revision: integer('revision').notNull(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [index('scim_subjects_profile_source_id_idx').on(table.profileSourceId)],
);

export const scimUsers = pgTable(
  'scim_users',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    provisioningDomainId: text('provisioning_domain_id').notNull(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    connectionUserKey: text('connection_user_key').notNull().unique(),
    userName: text('user_name').notNull(),
    userNameKey: text('user_name_key').notNull().unique(),
    primaryEmail: text('primary_email').notNull(),
    workEmailValueIndex: text('work_email_value_index').notNull(),
    emailValueIndex: text('email_value_index').notNull(),
    displayName: text('display_name').notNull(),
    formattedName: text('formatted_name').notNull(),
    givenName: text('given_name'),
    familyName: text('family_name'),
    serializedEmails: text('serialized_emails').notNull(),
    serializedAttributes: text('serialized_attributes'),
    externalId: text('external_id'),
    externalIdKey: text('external_id_key').unique(),
    active: boolean('active').notNull(),
    orderKey: text('order_key').notNull().unique(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [
    index('scim_users_connection_id_idx').on(table.connectionId),
    index('scim_users_provisioning_domain_id_idx').on(table.provisioningDomainId),
    index('scim_users_user_id_idx').on(table.userId),
  ],
);

export const scimGroups = pgTable(
  'scim_groups',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    provisioningDomainId: text('provisioning_domain_id').notNull(),
    revision: integer('revision').default(0).notNull(),
    displayName: text('display_name').notNull(),
    displayNameKey: text('display_name_key').notNull().unique(),
    externalId: text('external_id'),
    externalIdKey: text('external_id_key').unique(),
    orderKey: text('order_key').notNull().unique(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [
    index('scim_groups_connection_id_idx').on(table.connectionId),
    index('scim_groups_provisioning_domain_id_idx').on(table.provisioningDomainId),
  ],
);

export const scimProjectionGrants = pgTable(
  'scim_projection_grants',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    provisioningDomainId: text('provisioning_domain_id').notNull(),
    scimUserId: text('scim_user_id')
      .references(() => scimUsers.id)
      .notNull(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    sourceKind: text('source_kind').notNull(),
    sourceId: text('source_id').notNull(),
    sourceValue: text('source_value'),
    role: text('role').notNull(),
    grantKey: text('grant_key').notNull().unique(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [
    index('scim_projection_grants_connection_id_idx').on(table.connectionId),
    index('scim_projection_grants_provisioning_domain_id_idx').on(table.provisioningDomainId),
    index('scim_projection_grants_scim_user_id_idx').on(table.scimUserId),
    index('scim_projection_grants_user_id_idx').on(table.userId),
  ],
);

export const scimGroupMembers = pgTable(
  'scim_group_members',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id').notNull(),
    groupId: text('group_id')
      .references(() => scimGroups.id)
      .notNull(),
    scimUserId: text('scim_user_id')
      .references(() => scimUsers.id)
      .notNull(),
    membershipKey: text('membership_key').notNull().unique(),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [
    index('scim_group_members_connection_id_idx').on(table.connectionId),
    index('scim_group_members_group_id_idx').on(table.groupId),
    index('scim_group_members_scim_user_id_idx').on(table.scimUserId),
  ],
);
