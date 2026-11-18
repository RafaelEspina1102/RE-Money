import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";
import { categories } from "./categories";

export type RecurrenceType = "income" | "expense" | "transfer";
export type RecurrenceCycleColumn = "daily" | "weekly" | "monthly" | "yearly";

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
    /** daily | weekly | monthly | yearly (owner rules 2026-11-18, see src/shared/lib/recurrence.ts). */
    frequency: text("frequency").$type<RecurrenceCycleColumn>().notNull(),
    /** Every N days/weeks/months/years. */
    intervalCount: integer("interval_count").notNull().default(1),
    /** Weekly only: 0 = Sunday … 6 = Saturday. */
    weekday: integer("weekday"),
    /** Monthly/yearly: 1–31, or -1 for the last day of the month. */
    monthDay: integer("month_day"),
    /** Yearly only: 1–12. */
    month: integer("month"),
    /** "Starts on" date and time; the first occurrence is the first matching date on or after it. */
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
    check("recurrences_frequency_check", sql`frequency IN ('daily', 'weekly', 'monthly', 'yearly')`),
    check("recurrences_interval_check", sql`interval_count >= 1`),
    check(
      "recurrences_weekday_check",
      sql`(frequency = 'weekly') = (weekday IS NOT NULL) AND (weekday IS NULL OR weekday BETWEEN 0 AND 6)`,
    ),
    check(
      "recurrences_month_day_check",
      sql`(frequency IN ('monthly', 'yearly')) = (month_day IS NOT NULL) AND (month_day IS NULL OR month_day = -1 OR month_day BETWEEN 1 AND 31)`,
    ),
    check(
      "recurrences_month_check",
      sql`(frequency = 'yearly') = (month IS NOT NULL) AND (month IS NULL OR month BETWEEN 1 AND 12)`,
    ),
    check("recurrences_category_link", sql`(type IN ('income', 'expense')) = (category_id IS NOT NULL)`),
    check(
      "recurrences_transfer_link",
      sql`(type = 'transfer') = (to_account_id IS NOT NULL) AND (to_account_id IS NULL OR to_account_id <> account_id)`,
    ),
    index("recurrences_type_idx").on(sql`type`),
  ],
);
