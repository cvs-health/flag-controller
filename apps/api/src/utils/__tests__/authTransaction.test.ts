// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { beforeEach, describe, expect, it } from 'vitest';

import mockDb from 'test/mockDb.js';
import { currentDb, trackTransactions } from '../authTransaction.js';

let db: NodePgDatabase;
let tx: NodePgDatabase;

beforeEach(() => {
  const [database, methods] = mockDb();
  [tx] = mockDb();
  db = database;
  methods.transaction.mockImplementation((fn) => fn(tx));
});

describe('trackTransactions', () => {
  it('hands code inside a transaction that transaction, and code outside the database', async () => {
    const tracked = trackTransactions(db);
    let inside: unknown;

    const result = await tracked.transaction(async (handle) => {
      await Promise.resolve();
      inside = currentDb(db);
      return handle;
    });

    expect(result).toBe(tx);
    expect(inside).toBe(tx);
    expect(currentDb(db)).toBe(db);
  });

  it('stops handing out the transaction once it has finished, even to work it started', async () => {
    const tracked = trackTransactions(db);
    let later: Promise<unknown> = Promise.resolve();

    await tracked.transaction(async () => {
      later = new Promise((resolve) => setImmediate(() => resolve(currentDb(db))));
    });

    expect(await later).toBe(db);
  });

  it('keeps the rest of the database', () => {
    expect(trackTransactions(db).select).toBe(db.select);
  });
});
