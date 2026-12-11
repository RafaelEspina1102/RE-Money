import { sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { appSettings } from "@/db/schema";
import { getDefaultSettings } from "@/db/seed";
import {
  columnsOf,
  DATA_TABLES,
  type DataTableKey,
  INSERT_ORDER,
  insertRows,
  selectRows,
  type StoredRow,
  TABLE_NAMES,
} from "@/db/tables";

export { columnsOf, TABLE_NAMES };
export type BackupRow = StoredRow;
/** Backups cover every user-data table (the Recently deleted bin is not included). */
export const BACKUP_TABLES = DATA_TABLES;
export type BackupTableKey = DataTableKey;
export type BackupData = Record<BackupTableKey, BackupRow[]>;

export function readAllTables(ex: DbExecutor): BackupData {
  const data = {} as BackupData;
  for (const key of INSERT_ORDER) data[key] = selectRows(ex, key);
  return data;
}

/**
 * Replaces every row in every table with `data`, preserving IDs. Must run inside
 * `runWrite` so a failure leaves the current data untouched.
 */
export function replaceAllData(ex: DbExecutor, data: BackupData): void {
  // Children first. Entries cascade from transactions. `parent_id` is ON DELETE
  // RESTRICT, which SQLite enforces row by row, so detach subcategories first.
  ex.run(sql`UPDATE categories SET parent_id = NULL`);
  for (const table of ["transactions", "recurrences", "budgets", "debts", "credits", "savings_goals", "categories", "accounts", "app_settings", "exchange_rates", "trash"]) {
    ex.run(sql`DELETE FROM ${sql.identifier(table)}`);
  }
  ex.run(sql`DELETE FROM sqlite_sequence`);

  for (const key of INSERT_ORDER) insertRows(ex, key, data[key]);

  // Older backups may predate some settings; fill defaults without overwriting.
  const now = new Date();
  ex.insert(appSettings)
    .values(getDefaultSettings().map((setting) => ({ ...setting, updatedAt: now })))
    .onConflictDoNothing({ target: appSettings.key })
    .run();
}

/** When the first record still in the app was entered (epoch ms), or null when there are none. */
export function firstRecordCreatedAt(ex: DbExecutor): number | null {
  const row = ex.get<{ first: number | null }>(sql`SELECT MIN(created_at) AS first FROM transactions`);
  return row?.first === null || row?.first === undefined ? null : Number(row.first);
}
