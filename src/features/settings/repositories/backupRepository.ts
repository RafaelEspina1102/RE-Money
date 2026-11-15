import { getTableColumns, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import type { DbExecutor } from "@/db/client";
import {
  accounts,
  appSettings,
  budgets,
  categories,
  credits,
  debts,
  exchangeRates,
  recurrences,
  savingsGoals,
  transactionEntries,
  transactions,
} from "@/db/schema";
import { getDefaultSettings } from "@/db/seed";

export type BackupRow = Record<string, unknown>;

/**
 * Backup tables in insert order (parents before children). Keys are the JSON
 * names; rows use the SQL column names exactly as stored.
 */
export const BACKUP_TABLES = {
  settings: appSettings,
  accounts,
  categories,
  debts,
  credits,
  savingsGoals,
  recurrences,
  transactions,
  transactionEntries,
  budgets,
  exchangeRates,
} as const satisfies Record<string, SQLiteTable>;

export type BackupTableKey = keyof typeof BACKUP_TABLES;
export type BackupData = Record<BackupTableKey, BackupRow[]>;

export const TABLE_NAMES: Record<BackupTableKey, string> = {
  settings: "app_settings",
  accounts: "accounts",
  categories: "categories",
  debts: "debts",
  credits: "credits",
  savingsGoals: "savings_goals",
  recurrences: "recurrences",
  transactions: "transactions",
  transactionEntries: "transaction_entries",
  budgets: "budgets",
  exchangeRates: "exchange_rates",
};

export function readAllTables(ex: DbExecutor): BackupData {
  const data = {} as BackupData;
  for (const key of Object.keys(BACKUP_TABLES) as BackupTableKey[]) {
    data[key] = ex.all<BackupRow>(sql`SELECT * FROM ${sql.identifier(TABLE_NAMES[key])} ORDER BY rowid`);
  }
  return data;
}

/** SQL column metadata used by validation and insert. */
export function columnsOf(key: BackupTableKey) {
  return Object.entries(getTableColumns(BACKUP_TABLES[key])).map(([property, column]) => ({
    property,
    name: column.name,
    dataType: column.dataType,
    notNull: column.notNull,
    hasDefault: column.hasDefault,
    primary: column.primary,
  }));
}

/**
 * Replaces every row in every table with `data`, preserving IDs. Must run inside
 * `runWrite` so a failure leaves the current data untouched.
 */
export function replaceAllData(ex: DbExecutor, data: BackupData): void {
  // Children first. Entries cascade from transactions. `parent_id` is ON DELETE
  // RESTRICT, which SQLite enforces row by row, so detach subcategories first.
  ex.run(sql`UPDATE categories SET parent_id = NULL`);
  for (const table of ["transactions", "recurrences", "budgets", "debts", "credits", "savings_goals", "categories", "accounts", "app_settings", "exchange_rates"]) {
    ex.run(sql`DELETE FROM ${sql.identifier(table)}`);
  }
  ex.run(sql`DELETE FROM sqlite_sequence`);

  for (const key of Object.keys(BACKUP_TABLES) as BackupTableKey[]) {
    const table = BACKUP_TABLES[key];
    const columns = columnsOf(key);
    let rows = data[key];
    if (key === "categories") {
      // Parents before children so each insert satisfies the parent_id foreign key.
      rows = [...rows].sort((a, b) => Number(a.parent_id != null) - Number(b.parent_id != null));
    }
    for (const row of rows) {
      const values: Record<string, unknown> = {};
      for (const column of columns) {
        const raw = row[column.name];
        if (raw === undefined) continue;
        values[column.property] =
          raw === null
            ? null
            : column.dataType === "boolean"
              ? Boolean(raw)
              : column.dataType === "date"
                ? new Date(Number(raw))
                : raw;
      }
      // Values were type-checked by the backup validator.
      ex.insert(table).values(values as never).run();
    }
  }

  // Older backups may predate some settings; fill defaults without overwriting.
  const now = new Date();
  ex.insert(appSettings)
    .values(getDefaultSettings().map((setting) => ({ ...setting, updatedAt: now })))
    .onConflictDoNothing({ target: appSettings.key })
    .run();
}
