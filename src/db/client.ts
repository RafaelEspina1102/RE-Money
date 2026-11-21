import { drizzle } from "drizzle-orm/expo-sqlite";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as SQLite from "expo-sqlite";

import { translateDatabaseError } from "@/shared/lib/errors";

import { notifyDatabaseChanged } from "./changes";
import { logIntegrityViolations } from "./diagnostics";
import { runMigrations } from "./migrate";
import * as schema from "./schema";
import { seedSettings } from "./seed";

/**
 * The single local database file used by the app.
 */
export const DATABASE_NAME = "re-money.db";

/**
 * `enableChangeListener` is required for Drizzle's live queries to refresh
 * when a table changes. Without it, screens will show stale data after writes.
 */
export const sqlite = SQLite.openDatabaseSync(DATABASE_NAME, {
  enableChangeListener: true,
});

/**
 * The typed Drizzle client used by repositories.
 *
 * Repositories should import this `db` (or receive a transaction executor)
 * instead of opening their own SQLite connection.
 */
export const db = drizzle(sqlite, { schema });

export type AppDatabase = typeof db;

/**
 * Either the root client or a transaction handle. Repositories accept this so
 * they can run inside a service-owned transaction.
 *
 * Drizzle's expo-sqlite driver is synchronous: inside a transaction use the
 * sync terminators `.run()`, `.get()` and `.all()`, never `await`.
 */
export type DbExecutor = BaseSQLiteDatabase<"sync", SQLite.SQLiteRunResult, typeof schema>;

let initializationPromise: Promise<void> | null = null;

/**
 * Initializes the local database exactly once.
 *
 * This must run before any screen reads or writes data. It is safe to call
 * from multiple places because concurrent calls share the same promise.
 *
 * Startup order: PRAGMAs -> migrations -> default settings seed.
 */
export function initializeDatabase(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = setupDatabase().catch((error) => {
      // Allow a retry after a failed initialization.
      initializationPromise = null;
      throw error;
    });
  }

  return initializationPromise;
}

async function setupDatabase(): Promise<void> {
  // These pragmas must be set before any transaction or write.
  // `foreign_keys` is per-connection and defaults to OFF in SQLite.
  await sqlite.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  const foreignKeySetting = await sqlite.getFirstAsync<{
    foreign_keys: number;
  }>("PRAGMA foreign_keys");

  if (foreignKeySetting?.foreign_keys !== 1) {
    throw new Error(
      "SQLite foreign key enforcement could not be enabled. " +
        "Financial data integrity depends on foreign keys.",
    );
  }

  await runMigrations(sqlite, db);
  await seedSettings(db);

  // Development-only read-only ledger check (architecture §12.12). Skipped in production.
  if (__DEV__) logIntegrityViolations(db);
}

let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializes write operations.
 *
 * Expo SQLite's async API allows multiple writes to be in flight. Financial
 * use cases should wrap their `db.transaction(...)` calls with this lock so
 * two user actions cannot interleave.
 *
 * The queue continues even if one operation fails, and the caller still
 * receives the original result or error.
 */
export function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);

  writeQueue = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
}

/**
 * Runs `work` inside one SQLite transaction, serialized by the write lock.
 *
 * `work` MUST be synchronous. Drizzle's expo-sqlite transaction commits as soon
 * as the callback returns, so an async callback would commit before its writes.
 * Any thrown error rolls the transaction back and is translated to an AppError.
 */
export function runWrite<T>(work: (tx: DbExecutor) => T): Promise<T> {
  return withWriteLock(async () => {
    try {
      const committed = db.transaction((tx) => {
        const result = work(tx);
        if (result instanceof Promise) {
          throw new Error("runWrite callbacks must be synchronous.");
        }
        return result;
      });
      // Screens refresh even when SQLite's change hook stays silent (see `notifyDatabaseChanged`).
      notifyDatabaseChanged();
      return committed;
    } catch (error) {
      throw translateDatabaseError(error);
    }
  });
}
