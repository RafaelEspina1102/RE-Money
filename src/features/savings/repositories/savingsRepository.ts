import { asc, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { savingsGoals } from "@/db/schema";

export type SavingsGoalRow = typeof savingsGoals.$inferSelect;

export function listGoalRows(ex: DbExecutor): SavingsGoalRow[] {
  return ex.select().from(savingsGoals).orderBy(asc(savingsGoals.dueDate), asc(savingsGoals.createdAt)).all();
}

export function findGoal(ex: DbExecutor, id: number): SavingsGoalRow | undefined {
  return ex.select().from(savingsGoals).where(eq(savingsGoals.id, id)).get();
}

export function insertGoal(
  ex: DbExecutor,
  values: Pick<SavingsGoalRow, "name" | "icon" | "targetMinor" | "accountId" | "startDate" | "dueDate" | "note">,
): number {
  const now = Date.now();
  return ex
    .insert(savingsGoals)
    .values({ ...values, createdAt: now, updatedAt: now })
    .returning({ id: savingsGoals.id })
    .get().id;
}

export function updateGoalRow(
  ex: DbExecutor,
  id: number,
  values: Partial<Omit<SavingsGoalRow, "id" | "createdAt" | "updatedAt">>,
): void {
  ex.update(savingsGoals)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(savingsGoals.id, id))
    .run();
}

export function deleteGoalRow(ex: DbExecutor, id: number): void {
  ex.delete(savingsGoals).where(eq(savingsGoals.id, id)).run();
}
