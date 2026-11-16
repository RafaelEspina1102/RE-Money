import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export type TrashKind =
  | "transaction"
  | "debt_payment"
  | "credit_payment"
  | "savings_movement"
  | "debt"
  | "credit"
  | "savings_goal"
  | "account"
  | "category"
  | "budget"
  | "recurrence"
  | "records_reset"
  | "archive";

/**
 * Recently deleted bin (owner decision 2026-11-16). A delete saves an exact copy
 * of the removed rows here, then really deletes them, so no balance/budget/
 * analysis query ever has to skip "deleted" rows. Undo re-inserts the copy with
 * the same IDs. Items expire after 2 days. Not included in backups.
 */
export const trash = sqliteTable(
  "trash",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind").$type<TrashKind>().notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    /** Home-currency amount shown in the list, if any. */
    amountMinor: integer("amount_minor"),
    /** JSON: rows to re-insert and small fix-ups to re-apply (see trashService). */
    payload: text("payload").notNull(),
    /** Hidden from the Recently deleted list (e.g. an archive, undoable only from the Undo bar). */
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  () => [
    check("trash_expiry_after_creation", sql`expires_at > created_at`),
    index("trash_expires_idx").on(sql`expires_at`),
  ],
);
