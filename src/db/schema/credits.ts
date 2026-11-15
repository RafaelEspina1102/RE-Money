import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** An existing liability (credit card, bill). Creation moves no cash. */
export const credits = sqliteTable(
  "credits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("credit-card"),
    initialOwedMinor: integer("initial_owed_minor").notNull(),
    dueDate: text("due_date"),
    note: text("note"),
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [
    check("credits_owed_positive", sql`initial_owed_minor > 0`),
    index("credits_archived_idx").on(sql`archived_at`),
  ],
);
