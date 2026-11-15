import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";
import { categories } from "./categories";

export type RecurrenceType = "income" | "expense" | "transfer";
export type RecurrenceFrequencyColumn = "days" | "monthly" | "yearly";

/**
 * Templates that create ordinary income/expense/transfer transactions on a
 * schedule (MoneyWallet recurrent transactions/transfers). Created transactions
 * link back via `transactions.recurrence_id`. `last_occurrence_at` is schedule
 * state (what has been created), not a cached financial total.
 */
export const recurrences = sqliteTable(
  "recurrences",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<RecurrenceType>().notNull(),
    /** In `currency_code` (or the home currency when NULL). */
    amountMinor: integer("amount_minor").notNull(),
    /** ISO code of a foreign currency, e.g. "USD"; NULL = the app's home currency. */
    currencyCode: text("currency_code"),
    /** Income/expense account, or transfer source. */
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    toAccountId: integer("to_account_id").references(() => accounts.id, { onDelete: "restrict" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "restrict" }),
    note: text("note"),
    frequency: text("frequency").$type<RecurrenceFrequencyColumn>().notNull(),
    intervalDays: integer("interval_days"),
    /** First occurrence, epoch ms; later occurrences keep its local time of day. */
    startAt: integer("start_at").notNull(),
    /** Optional last day (inclusive, `YYYY-MM-DD`) an occurrence may fall on. */
    endDate: text("end_date"),
    lastOccurrenceAt: integer("last_occurrence_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("recurrences_type_check", sql`type IN ('income', 'expense', 'transfer')`),
    check("recurrences_amount_positive", sql`amount_minor > 0`),
    check("recurrences_frequency_check", sql`frequency IN ('days', 'monthly', 'yearly')`),
    check(
      "recurrences_interval_check",
      sql`(frequency = 'days') = (interval_days IS NOT NULL) AND (interval_days IS NULL OR interval_days >= 1)`,
    ),
    check("recurrences_category_link", sql`(type IN ('income', 'expense')) = (category_id IS NOT NULL)`),
    check(
      "recurrences_transfer_link",
      sql`(type = 'transfer') = (to_account_id IS NOT NULL) AND (to_account_id IS NULL OR to_account_id <> account_id)`,
    ),
    index("recurrences_type_idx").on(sql`type`),
  ],
);
