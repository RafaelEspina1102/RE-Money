import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";

export type DebtDirection = "borrowed" | "lent";

/** Borrowing (you owe) and lending (you are owed). Outstanding is derived. */
export const debts = sqliteTable(
  "debts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    direction: text("direction").$type<DebtDirection>().notNull(),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("handshake"),
    principalMinor: integer("principal_minor").notNull(),
    startDate: text("start_date").notNull(),
    dueDate: text("due_date"),
    /** Account affected at creation (funding transaction). Not a payment source. */
    accountId: integer("account_id").references(() => accounts.id, { onDelete: "set null" }),
    /**
     * Set on the security deposit of a secured credit card: a `lent` debt (the bank
     * owes the deposit back) linked to that credit account. At most one per account.
     */
    /**
     * Installment plan (owner decision 2026-12-11): number of monthly installments, or
     * null for none. With a plan, `due_date` is the first installment's due date.
     */
    installmentCount: integer("installment_count"),
    /** Plan only: total to pay (≥ the amount; the difference is interest). Null = the amount (0%). */
    totalMinor: integer("total_minor"),
    securedAccountId: integer("secured_account_id").references(() => accounts.id, { onDelete: "set null" }),
    note: text("note"),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("debts_direction_check", sql`direction IN ('borrowed', 'lent')`),
    check("debts_principal_positive", sql`principal_minor > 0`),
    index("debts_direction_archived_idx").on(sql`direction`, sql`archived_at`),
    index("debts_account_idx").on(sql`account_id`),
    uniqueIndex("debts_secured_account_unique")
      .on(sql`secured_account_id`)
      .where(sql`secured_account_id IS NOT NULL`),
  ],
);
