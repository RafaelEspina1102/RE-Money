import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Key-value preferences (currency, theme, ...). See architecture §8.2.9. */
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
