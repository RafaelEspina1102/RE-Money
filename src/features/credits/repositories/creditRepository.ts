import { asc, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { credits } from "@/db/schema";

export type CreditRow = typeof credits.$inferSelect;

export function listCreditRows(ex: DbExecutor): CreditRow[] {
  return ex.select().from(credits).orderBy(asc(credits.dueDate), asc(credits.createdAt)).all();
}

export function findCredit(ex: DbExecutor, id: number): CreditRow | undefined {
  return ex.select().from(credits).where(eq(credits.id, id)).get();
}

/** The credit a credit-account expense/transfer created, if any. */
export function findCreditBySource(ex: DbExecutor, transactionId: number): CreditRow | undefined {
  return ex.select().from(credits).where(eq(credits.sourceTransactionId, transactionId)).get();
}

export function insertCredit(
  ex: DbExecutor,
  values: Pick<CreditRow, "name" | "icon" | "initialOwedMinor" | "dueDate" | "note"> &
    Partial<Pick<CreditRow, "accountId" | "sourceTransactionId" | "installmentCount" | "totalMinor">>,
): number {
  const now = Date.now();
  return ex
    .insert(credits)
    .values({ ...values, createdAt: now, updatedAt: now })
    .returning({ id: credits.id })
    .get().id;
}

export function updateCreditRow(
  ex: DbExecutor,
  id: number,
  values: Partial<
    Pick<CreditRow, "name" | "icon" | "initialOwedMinor" | "dueDate" | "note" | "archivedAt" | "installmentCount" | "totalMinor">
  >,
): void {
  ex.update(credits)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(credits.id, id))
    .run();
}

export function deleteCreditRow(ex: DbExecutor, id: number): void {
  ex.delete(credits).where(eq(credits.id, id)).run();
}
