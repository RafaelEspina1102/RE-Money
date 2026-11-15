import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";
import { categories } from "./categories";
import { credits } from "./credits";
import { debts } from "./debts";
import { recurrences } from "./recurrences";
import { savingsGoals } from "./savings";

export const TRANSACTION_TYPES = [
  "income",
  "expense",
  "transfer",
  "debt_borrow",
  "debt_lend",
  "debt_repay",
  "debt_collect",
  "credit_payment",
  "savings_deposit",
  "savings_withdraw",
] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Transaction header: the meaning of a money movement. See architecture §8.2.3. */
export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<TransactionType>().notNull(),
    /** Always positive; direction comes from `type` and the entries. */
    amountMinor: integer("amount_minor").notNull(),
    occurredAt: integer("occurred_at").notNull(),
    localDate: text("local_date").notNull(),
    period: text("period").notNull(),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "restrict" }),
    debtId: integer("debt_id").references(() => debts.id, { onDelete: "restrict" }),
    creditId: integer("credit_id").references(() => credits.id, { onDelete: "restrict" }),
    savingsGoalId: integer("savings_goal_id").references(() => savingsGoals.id, {
      onDelete: "restrict",
    }),
    note: text("note"),
    /** Set when created by a recurrence; cleared if the recurrence is deleted. */
    recurrenceId: integer("recurrence_id").references(() => recurrences.id, { onDelete: "set null" }),
    /** Display-only record of a foreign-currency occurrence; `amount_minor` stays in the home currency. */
    originalCurrency: text("original_currency"),
    originalAmountMinor: integer("original_amount_minor"),
    exchangeRateScaled: integer("exchange_rate_scaled"),
    /** Date of the rate used; differs from `local_date` when an approximate (older/newer) rate was used. */
    rateDate: text("rate_date"),
    idempotencyKey: text("idempotency_key"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check(
      "transactions_type_check",
      sql`type IN ('income','expense','transfer','debt_borrow','debt_lend','debt_repay','debt_collect','credit_payment','savings_deposit','savings_withdraw')`,
    ),
    check("transactions_amount_positive", sql`amount_minor > 0`),
    check("transactions_period_matches_date", sql`period = substr(local_date, 1, 7)`),
    check(
      "transactions_category_link",
      sql`(type IN ('income','expense')) = (category_id IS NOT NULL)`,
    ),
    check(
      "transactions_debt_link",
      sql`(type IN ('debt_borrow','debt_lend','debt_repay','debt_collect')) = (debt_id IS NOT NULL)`,
    ),
    check("transactions_credit_link", sql`(type = 'credit_payment') = (credit_id IS NOT NULL)`),
    check(
      "transactions_savings_link",
      sql`(type IN ('savings_deposit','savings_withdraw')) = (savings_goal_id IS NOT NULL)`,
    ),
    uniqueIndex("transactions_idempotency_unique")
      .on(sql`idempotency_key`)
      .where(sql`idempotency_key IS NOT NULL`),
    index("transactions_period_occurred_idx").on(sql`period`, sql`occurred_at`),
    index("transactions_type_period_idx").on(sql`type`, sql`period`),
    index("transactions_category_period_idx").on(sql`category_id`, sql`period`),
    index("transactions_debt_idx").on(sql`debt_id`),
    index("transactions_credit_idx").on(sql`credit_id`),
    index("transactions_savings_idx").on(sql`savings_goal_id`),
    index("transactions_occurred_idx").on(sql`occurred_at`),
    index("transactions_recurrence_idx").on(sql`recurrence_id`),
  ],
);

/** Signed cash effect on one account: positive increases it, negative decreases it. */
export const transactionEntries = sqliteTable(
  "transaction_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  () => [
    check("entries_amount_non_zero", sql`amount_minor <> 0`),
    index("entries_transaction_idx").on(sql`transaction_id`),
    index("entries_account_idx").on(sql`account_id`, sql`created_at`),
  ],
);
