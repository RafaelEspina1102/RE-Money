import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { categories } from "./categories";

/** One limit per top-level expense category per `YYYY-MM`. Spent is derived. */
export const budgets = sqliteTable(
  "budgets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    period: text("period").notNull(),
    limitMinor: integer("limit_minor").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("budgets_limit_non_negative", sql`limit_minor >= 0`),
    uniqueIndex("budgets_category_period_unique").on(sql`category_id`, sql`period`),
    index("budgets_period_idx").on(sql`period`),
  ],
);
