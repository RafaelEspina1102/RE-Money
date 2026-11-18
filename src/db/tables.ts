import { getTableColumns, type SQL, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import type { DbExecutor } from "./client";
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
} from "./schema";

/**
 * User-data tables in insert order (parents before children). Shared by backup
 * restore and the Recently deleted bin, which both save rows exactly as stored
 * (SQL column names) and put them back with the same IDs.
 */
export const DATA_TABLES = {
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

export type DataTableKey = keyof typeof DATA_TABLES;
export type StoredRow = Record<string, unknown>;

export const TABLE_NAMES: Record<DataTableKey, string> = {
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

export const INSERT_ORDER = Object.keys(DATA_TABLES) as DataTableKey[];

/** SQL column metadata used by validation and insert. */
export function columnsOf(key: DataTableKey) {
  return Object.entries(getTableColumns(DATA_TABLES[key])).map(([property, column]) => ({
    property,
    name: column.name,
    dataType: column.dataType,
    notNull: column.notNull,
    hasDefault: column.hasDefault,
    primary: column.primary,
  }));
}

/** Rows exactly as stored, optionally filtered (`where` is a raw SQL condition). */
export function selectRows(ex: DbExecutor, key: DataTableKey, where?: SQL): StoredRow[] {
  const filter = where ? sql` WHERE ${where}` : sql``;
  return ex.all<StoredRow>(sql`SELECT * FROM ${sql.identifier(TABLE_NAMES[key])}${filter} ORDER BY rowid`);
}

/**
 * Converts a recurrence saved before migration 0005 (frequency days/monthly/yearly
 * + interval_days) to the current rule columns, the same way the migration does.
 * Used when restoring old backups or Recently deleted items.
 */
export function upgradeLegacyRecurrenceRow(row: StoredRow): StoredRow {
  if (row.interval_count !== undefined && row.frequency !== "days") return row;
  const start = new Date(Number(row.start_at));
  const { interval_days: intervalDays, ...rest } = row;
  const frequency = row.frequency === "days" ? "daily" : row.frequency;
  return {
    ...rest,
    frequency,
    interval_count: row.frequency === "days" ? Number(intervalDays ?? 1) : 1,
    weekday: null,
    month_day: frequency === "monthly" || frequency === "yearly" ? start.getDate() : null,
    month: frequency === "yearly" ? start.getMonth() + 1 : null,
  };
}

/** Inserts stored rows back, keeping their IDs. Must run inside `runWrite`. */
export function insertRows(ex: DbExecutor, key: DataTableKey, rows: StoredRow[]): void {
  const table = DATA_TABLES[key];
  const columns = columnsOf(key);
  let ordered = key === "recurrences" ? rows.map(upgradeLegacyRecurrenceRow) : rows;
  if (key === "categories") {
    // Parents before children so each insert satisfies the parent_id foreign key.
    ordered = [...rows].sort((a, b) => Number(a.parent_id != null) - Number(b.parent_id != null));
  }
  for (const row of ordered) {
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
    // Callers have validated or captured these rows from the database itself.
    ex.insert(table).values(values as never).run();
  }
}
