import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export type AccountKind = "cash" | "credit";

/**
 * Real places where money is held. The current balance is never stored:
 * it is `opening_balance_minor + SUM(transaction_entries.amount_minor)`.
 *
 * A `credit` account (credit card) uses `opening_balance_minor` as its credit
 * limit, so its balance is the credit still available. Spending or transferring
 * from it creates a credit (debt section); paying that credit puts the money back.
 */
export const accounts = sqliteTable(
  "accounts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("wallet"),
    color: text("color").notNull().default("#1E88E5"),
    kind: text("kind").$type<AccountKind>().notNull().default("cash"),
    openingBalanceMinor: integer("opening_balance_minor").notNull().default(0),
    /** `YYYY-MM-DD`; the opening balance only counts from this date. */
    openedOn: text("opened_on").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    uniqueIndex("accounts_active_name_unique")
      .on(sql`lower(name)`)
      .where(sql`archived_at IS NULL`),
    index("accounts_archived_sort_idx").on(sql`archived_at`, sql`sort_order`),
  ],
);
