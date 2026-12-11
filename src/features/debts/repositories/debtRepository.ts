import { asc, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { debts } from "@/db/schema";

export type DebtRow = typeof debts.$inferSelect;

export function listDebtRows(ex: DbExecutor): DebtRow[] {
  return ex.select().from(debts).orderBy(asc(debts.dueDate), asc(debts.startDate)).all();
}

export function findDebt(ex: DbExecutor, id: number): DebtRow | undefined {
  return ex.select().from(debts).where(eq(debts.id, id)).get();
}

/** The security deposit debt of a secured credit account, if it has one. */
export function findSecurityDeposit(ex: DbExecutor, creditAccountId: number): DebtRow | undefined {
  return ex.select().from(debts).where(eq(debts.securedAccountId, creditAccountId)).get();
}

export function insertDebt(
  ex: DbExecutor,
  values: Omit<DebtRow, "id" | "archivedAt" | "createdAt" | "updatedAt">,
): number {
  const now = Date.now();
  return ex
    .insert(debts)
    .values({ ...values, createdAt: now, updatedAt: now })
    .returning({ id: debts.id })
    .get().id;
}

export function updateDebtRow(
  ex: DbExecutor,
  id: number,
  values: Partial<Omit<DebtRow, "id" | "direction" | "createdAt" | "updatedAt">>,
): void {
  ex.update(debts)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(debts.id, id))
    .run();
}

export function deleteDebtRow(ex: DbExecutor, id: number): void {
  ex.delete(debts).where(eq(debts.id, id)).run();
}
