import { sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { appSettings } from "@/db/schema";
import { getDefaultSettings } from "@/db/seed";

/**
 * Removes every money record but keeps the setup: accounts (opening balance set
 * to 0, so every balance becomes 0; credit accounts keep their limit, so they are
 * fully available again) and categories. Budgets, debts, credits and
 * savings goals are removed because they belong to the old budgeting period.
 * Recurrences are kept: like categories they are setup (rent, salary), and they
 * continue from their next occurrence; already-created transactions are gone.
 * Must run inside `runWrite`.
 */
export function wipeRecordsKeepSetup(ex: DbExecutor): void {
  ex.run(sql`DELETE FROM transactions`); // entries cascade
  ex.run(sql`DELETE FROM budgets`);
  ex.run(sql`DELETE FROM debts`);
  ex.run(sql`DELETE FROM credits`);
  ex.run(sql`DELETE FROM savings_goals`);
  ex.run(sql`UPDATE accounts SET opening_balance_minor = 0, updated_at = ${Date.now()} WHERE kind = 'cash'`);
  ex.run(sql`DELETE FROM app_settings WHERE key = 'last_account_id'`);
  // IDs are NOT restarted here: Undo puts the erased rows back with their old IDs,
  // so new records created after the reset must not reuse them.
}

/** Erases all data and settings, leaving the database as on a fresh install. Must run inside `runWrite`. */
export function wipeEverything(ex: DbExecutor): void {
  wipeRecordsKeepSetup(ex);
  ex.run(sql`DELETE FROM recurrences`);
  ex.run(sql`DELETE FROM exchange_rates`);
  // Reset everything is not undoable (owner decision), so the bin is emptied too.
  ex.run(sql`DELETE FROM trash`);
  // parent_id is ON DELETE RESTRICT (checked row by row), so detach subcategories first.
  ex.run(sql`UPDATE categories SET parent_id = NULL`);
  ex.run(sql`DELETE FROM categories`);
  ex.run(sql`DELETE FROM accounts`);
  ex.run(sql`DELETE FROM app_settings`);
  ex.run(sql`DELETE FROM sqlite_sequence`);
  const now = new Date();
  ex.insert(appSettings)
    .values(getDefaultSettings().map((setting) => ({ ...setting, updatedAt: now })))
    .run();
}

const COUNTED = ["accounts", "categories", "transactions", "budgets", "debts", "credits", "savings_goals", "recurrences"] as const;
export type CountedTable = (typeof COUNTED)[number];

export function countRows(ex: DbExecutor): Record<CountedTable, number> {
  const result = {} as Record<CountedTable, number>;
  for (const table of COUNTED) {
    result[table] = Number(ex.get<{ n: number }>(sql`SELECT COUNT(*) AS n FROM ${sql.identifier(table)}`)?.n ?? 0);
  }
  return result;
}
