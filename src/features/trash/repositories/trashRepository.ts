import { and, desc, eq, gt, lte } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { trash } from "@/db/schema";

export type TrashRow = typeof trash.$inferSelect;
export type NewTrashRow = Omit<TrashRow, "id">;

export function insertTrash(ex: DbExecutor, row: NewTrashRow): number {
  return ex.insert(trash).values(row).returning({ id: trash.id }).get().id;
}

export function findTrash(ex: DbExecutor, id: number): TrashRow | undefined {
  return ex.select().from(trash).where(eq(trash.id, id)).get();
}

/** Items still in the bin, newest first. */
export function listTrash(ex: DbExecutor, now: number, includeHidden = false): TrashRow[] {
  const alive = gt(trash.expiresAt, now);
  return ex
    .select()
    .from(trash)
    .where(includeHidden ? alive : and(alive, eq(trash.hidden, false)))
    .orderBy(desc(trash.createdAt), desc(trash.id))
    .all();
}

export function newestTrash(ex: DbExecutor): TrashRow | undefined {
  return ex.select().from(trash).orderBy(desc(trash.id)).get();
}

export function deleteTrashRow(ex: DbExecutor, id: number): void {
  ex.delete(trash).where(eq(trash.id, id)).run();
}

export function deleteExpiredTrash(ex: DbExecutor, now: number): void {
  ex.delete(trash).where(lte(trash.expiresAt, now)).run();
}

export function deleteAllTrash(ex: DbExecutor): void {
  // A WHERE clause keeps SQLite from using the truncate optimization, which skips change events.
  ex.delete(trash).where(gt(trash.id, 0)).run();
}
