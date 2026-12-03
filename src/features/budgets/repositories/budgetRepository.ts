import { and, desc, eq, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { budgets } from "@/db/schema";

import { ledgerPartsSql, visibleTransactionSql } from "../../transactions/repositories/ledgerRepository";

export type BudgetRow = typeof budgets.$inferSelect;

export function listBudgetsForPeriod(ex: DbExecutor, period: string): BudgetRow[] {
  return ex.select().from(budgets).where(eq(budgets.period, period)).all();
}

export function findBudget(ex: DbExecutor, categoryId: number, period: string): BudgetRow | undefined {
  return ex
    .select()
    .from(budgets)
    .where(and(eq(budgets.categoryId, categoryId), eq(budgets.period, period)))
    .get();
}

export function upsertBudget(ex: DbExecutor, categoryId: number, period: string, limitMinor: number): void {
  const now = Date.now();
  ex.insert(budgets)
    .values({ categoryId, period, limitMinor, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [budgets.categoryId, budgets.period],
      set: { limitMinor, updatedAt: now },
    })
    .run();
}

export function deleteBudgetRow(ex: DbExecutor, categoryId: number, period: string): void {
  ex.delete(budgets)
    .where(and(eq(budgets.categoryId, categoryId), eq(budgets.period, period)))
    .run();
}

export function listBudgetPeriods(ex: DbExecutor): { period: string; count: number; total: number }[] {
  return ex
    .select({
      period: budgets.period,
      count: sql<number>`COUNT(*)`,
      total: sql<number>`SUM(${budgets.limitMinor})`,
    })
    .from(budgets)
    .groupBy(budgets.period)
    .orderBy(desc(budgets.period))
    .all();
}

/** Expense spent per top-level category for a period (children roll up, debt extras included). */
export function expenseByRootCategory(ex: DbExecutor, period: string): Map<number, number> {
  const rows = ex.all<{ rootId: number; total: number }>(sql`
    SELECT COALESCE(c.parent_id, c.id) AS rootId, SUM(t.amount_minor) AS total
    FROM ${ledgerPartsSql} t JOIN categories c ON c.id = t.category_id
    WHERE t.type = 'expense' AND t.period = ${period}
      AND ${visibleTransactionSql(sql.raw("t.id"))}
    GROUP BY rootId
  `);
  return new Map(rows.map((row) => [row.rootId, Number(row.total)]));
}
