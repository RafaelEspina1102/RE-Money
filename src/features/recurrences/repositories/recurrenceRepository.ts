import { asc, eq, or, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { recurrences, transactions } from "@/db/schema";

export type RecurrenceRow = typeof recurrences.$inferSelect;
export type RecurrenceValues = Omit<RecurrenceRow, "id" | "lastOccurrenceAt" | "createdAt" | "updatedAt">;

export function listRecurrenceRows(ex: DbExecutor): RecurrenceRow[] {
  return ex.select().from(recurrences).orderBy(asc(recurrences.startAt), asc(recurrences.id)).all();
}

export function findRecurrence(ex: DbExecutor, id: number): RecurrenceRow | undefined {
  return ex.select().from(recurrences).where(eq(recurrences.id, id)).get();
}

export function insertRecurrence(ex: DbExecutor, values: RecurrenceValues): number {
  const now = Date.now();
  return ex
    .insert(recurrences)
    .values({ ...values, lastOccurrenceAt: null, createdAt: now, updatedAt: now })
    .returning({ id: recurrences.id })
    .get().id;
}

export function updateRecurrenceRow(
  ex: DbExecutor,
  id: number,
  values: Partial<RecurrenceValues & { lastOccurrenceAt: number | null }>,
): void {
  ex.update(recurrences)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(recurrences.id, id))
    .run();
}

/** Deletes the template; transactions it created stay, with their link cleared. */
export function deleteRecurrenceRow(ex: DbExecutor, id: number): void {
  ex.update(transactions).set({ recurrenceId: null }).where(eq(transactions.recurrenceId, id)).run();
  ex.delete(recurrences).where(eq(recurrences.id, id)).run();
}

export function countRecurrencesUsingAccount(ex: DbExecutor, accountId: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(recurrences)
    .where(or(eq(recurrences.accountId, accountId), eq(recurrences.toAccountId, accountId)))
    .get();
  return Number(row?.count ?? 0);
}

export function countRecurrencesUsingCategory(ex: DbExecutor, categoryId: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(recurrences)
    .where(eq(recurrences.categoryId, categoryId))
    .get();
  return Number(row?.count ?? 0);
}
