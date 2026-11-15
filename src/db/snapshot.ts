import { deserializeDatabaseAsync } from "expo-sqlite";

import journal from "../../drizzle/meta/_journal.json";
import { sqlite } from "./client";

/** Number of generated migrations this build knows; stored in backups as `schemaVersion`. */
export const CURRENT_SCHEMA_VERSION = journal.entries.length;

export const SNAPSHOT_TABLES = [
  "app_settings",
  "accounts",
  "categories",
  "debts",
  "credits",
  "savings_goals",
  "recurrences",
  "transactions",
  "transaction_entries",
  "budgets",
  "exchange_rates",
] as const;

export type SnapshotTable = (typeof SNAPSHOT_TABLES)[number];

/** A consistent copy of the whole database file (includes committed WAL pages). */
export function serializeDatabase(): Promise<Uint8Array> {
  return sqlite.serializeAsync();
}

/**
 * Reads the rows of an exact SQLite backup without touching the live database:
 * the file is opened in memory, read, and closed.
 */
export async function readSnapshot(bytes: Uint8Array): Promise<{
  schemaVersion: number;
  tables: Partial<Record<SnapshotTable, Record<string, unknown>[]>>;
}> {
  const snapshot = await deserializeDatabaseAsync(bytes);
  try {
    const present = new Set(
      (await snapshot.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map(
        (row) => row.name,
      ),
    );
    if (!present.has("accounts") || !present.has("transactions")) {
      throw new Error("This file is not a RE-Money database.");
    }
    const migrations = present.has("__drizzle_migrations")
      ? await snapshot.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM __drizzle_migrations")
      : null;
    const tables: Partial<Record<SnapshotTable, Record<string, unknown>[]>> = {};
    for (const table of SNAPSHOT_TABLES) {
      if (present.has(table)) {
        tables[table] = await snapshot.getAllAsync<Record<string, unknown>>(`SELECT * FROM "${table}" ORDER BY rowid`);
      }
    }
    return { schemaVersion: Number(migrations?.count ?? 0), tables };
  } finally {
    await snapshot.closeAsync();
  }
}
