import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";

/**
 * A liability to pay. Either an existing one entered by hand (no account,
 * creation moves no cash), or one created by spending/transferring from a
 * credit account: then `account_id` is that credit account (payments replenish
 * it) and `source_transaction_id` is the expense/transfer that created it.
 * `source_transaction_id` has no foreign key (it would make credits and
 * transactions reference each other); diagnostics check it instead.
 */
export const credits = sqliteTable(
  "credits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("credit-card"),
    initialOwedMinor: integer("initial_owed_minor").notNull(),
    dueDate: text("due_date"),
    accountId: integer("account_id").references(() => accounts.id, { onDelete: "restrict" }),
    sourceTransactionId: integer("source_transaction_id"),
    /**
     * Installment plan (owner decision 2026-12-11): number of monthly installments, or
     * null for none. With a plan, `due_date` is the first installment's due date.
     */
    installmentCount: integer("installment_count"),
    /** Plan only: total to pay (≥ the amount; the difference is interest). Null = the amount (0%). */
    totalMinor: integer("total_minor"),
    note: text("note"),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("credits_owed_positive", sql`initial_owed_minor > 0`),
    index("credits_archived_idx").on(sql`archived_at`),
    uniqueIndex("credits_source_unique")
      .on(sql`source_transaction_id`)
      .where(sql`source_transaction_id IS NOT NULL`),
  ],
);
