// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { AsyncLocalStorage } from 'node:async_hooks';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

const openTransaction = new AsyncLocalStorage<{ tx?: NodePgDatabase }>();

/**
 * Wraps the database Better Auth's adapter uses, so code its callbacks run (SSO and SCIM resolvers,
 * database hooks) can reach the same transaction through `currentDb` and see its uncommitted rows.
 */
export function trackTransactions(db: NodePgDatabase): NodePgDatabase {
  const tracked: NodePgDatabase = Object.create(db);
  tracked.transaction = (fn, config) =>
    db.transaction(async (tx) => {
      const store: { tx?: NodePgDatabase } = { tx };
      try {
        return await openTransaction.run(store, () => fn(tx));
      } finally {
        // Hooks queued until after the commit still see this store, and must not use the finished transaction.
        store.tx = undefined;
      }
    }, config);

  return tracked;
}

/** The Better Auth transaction this call runs in, otherwise `db`. */
export function currentDb(db: NodePgDatabase): NodePgDatabase {
  return openTransaction.getStore()?.tx ?? db;
}
