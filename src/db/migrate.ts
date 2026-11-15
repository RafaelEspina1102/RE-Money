import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import type { SQLiteDatabase } from "expo-sqlite";

import migrations from "../../drizzle/migrations";
import type { AppDatabase } from "./client";

/**
 * Thrown when a pending migration fails. Drizzle applies pending migrations in
 * one transaction, so nothing from this update was kept and the data is still
 * at `fromVersion` (architecture §14.6).
 */
export class MigrationError extends Error {
  readonly fromVersion: number;
  readonly toVersion: number;
  /** Tag of the first migration that could not be applied, e.g. `0001_ledger_schema`. */
  readonly failedTag: string;
  /** Short identifier safe to show the user (no SQL, no financial data). */
  readonly errorId: string;

  constructor(fromVersion: number, toVersion: number, failedTag: string, cause: unknown) {
    super(`Database update ${fromVersion} → ${toVersion} failed at ${failedTag}`, { cause });
    this.name = "MigrationError";
    this.fromVersion = fromVersion;
    this.toVersion = toVersion;
    this.failedTag = failedTag;
    this.errorId = `MIG-${failedTag.slice(0, 4)}-${fromVersion}-${toVersion}`;
  }
}

async function appliedMigrationCount(sqlite: SQLiteDatabase): Promise<number> {
  try {
    const row = await sqlite.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM __drizzle_migrations",
    );
    return Number(row?.count ?? 0);
  } catch {
    return 0; // Fresh install: the bookkeeping table doesn't exist yet.
  }
}

/**
 * Applies all pending generated migrations.
 *
 * Drizzle owns the migration bookkeeping table (`__drizzle_migrations`), so
 * this is safe to call on every startup. Errors propagate to
 * `initializeDatabase()` so the app can show a recovery screen instead of
 * running against a partially migrated database.
 */
export async function runMigrations(sqlite: SQLiteDatabase, database: AppDatabase): Promise<void> {
  const entries = migrations.journal.entries;
  const fromVersion = await appliedMigrationCount(sqlite);
  try {
    await migrate(database, migrations);
  } catch (error) {
    const failed = entries[Math.min(fromVersion, entries.length - 1)];
    throw new MigrationError(fromVersion, entries.length, failed?.tag ?? "unknown", error);
  }
}
