import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { accounts } from "./accounts";

/**
 * Savings goals. Progress is derived from savings_deposit/savings_withdraw
 * transactions. `completed_at` records the user closing the goal
 * ("Withdraw everything", MoneyWallet `complete`); it is not a cached total.
 */
export const savingsGoals = sqliteTable(
  "savings_goals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("piggy-bank"),
    targetMinor: integer("target_minor").notNull(),
    /** Default account pre-filled in deposit/withdraw forms. */
    accountId: integer("account_id").references(() => accounts.id, { onDelete: "set null" }),
    startDate: text("start_date").notNull(),
    dueDate: text("due_date"),
    completedAt: integer("completed_at"),
    note: text("note"),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("savings_target_positive", sql`target_minor > 0`),
    index("savings_archived_idx").on(sql`archived_at`),
  ],
);
