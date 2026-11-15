import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export type CategoryKind = "income" | "expense";

/**
 * Income/expense categories. MoneyWallet-style one-level nesting through
 * `parent_id`; the same-kind and one-level rules live in the category service.
 */
export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    kind: text("kind").$type<CategoryKind>().notNull(),
    icon: text("icon").notNull().default("tag"),
    color: text("color").notNull().default("#607D8B"),
    parentId: integer("parent_id").references((): AnySQLiteColumn => categories.id, {
      onDelete: "restrict",
    }),
    /** MoneyWallet `show_report`: false hides the category from Analysis only. */
    showInReports: integer("show_in_reports", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("categories_kind_check", sql`kind IN ('income', 'expense')`),
    check("categories_not_own_parent", sql`parent_id IS NULL OR parent_id <> id`),
    uniqueIndex("categories_active_name_unique")
      .on(sql`kind`, sql`lower(name)`)
      .where(sql`archived_at IS NULL`),
    index("categories_kind_archived_sort_idx").on(sql`kind`, sql`archived_at`, sql`sort_order`),
    index("categories_parent_idx").on(sql`parent_id`),
  ],
);
