import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { budgets, categories, type CategoryKind } from "@/db/schema";

export type CategoryRow = typeof categories.$inferSelect;

export function listCategories(ex: DbExecutor): CategoryRow[] {
  return ex
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(sql`lower(${categories.name})`))
    .all();
}

export function findCategory(ex: DbExecutor, id: number): CategoryRow | undefined {
  return ex.select().from(categories).where(eq(categories.id, id)).get();
}

export function isActiveCategoryNameTaken(
  ex: DbExecutor,
  kind: CategoryKind,
  name: string,
  excludeId?: number,
): boolean {
  const conditions = [
    eq(categories.kind, kind),
    isNull(categories.archivedAt),
    sql`lower(${categories.name}) = lower(${name})`,
  ];
  if (excludeId !== undefined) conditions.push(ne(categories.id, excludeId));
  return (
    ex.select({ id: categories.id }).from(categories).where(and(...conditions)).get() !== undefined
  );
}

export function countChildren(ex: DbExecutor, id: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(categories)
    .where(eq(categories.parentId, id))
    .get();
  return Number(row?.count ?? 0);
}

export function countBudgets(ex: DbExecutor, categoryId: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(budgets)
    .where(eq(budgets.categoryId, categoryId))
    .get();
  return Number(row?.count ?? 0);
}

export type CategoryValues = Pick<
  CategoryRow,
  "name" | "kind" | "icon" | "color" | "parentId" | "showInReports"
>;

export function insertCategory(ex: DbExecutor, values: CategoryValues): number {
  const now = Date.now();
  const next = ex
    .select({ next: sql<number>`COALESCE(MAX(${categories.sortOrder}), 0) + 1` })
    .from(categories)
    .get();
  return ex
    .insert(categories)
    .values({ ...values, sortOrder: Number(next?.next ?? 1), createdAt: now, updatedAt: now })
    .returning({ id: categories.id })
    .get().id;
}

export function updateCategoryRow(
  ex: DbExecutor,
  id: number,
  values: Partial<Omit<CategoryValues, "kind"> & { archivedAt: number | null }>,
): void {
  ex.update(categories)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(categories.id, id))
    .run();
}

export function deleteCategoryRow(ex: DbExecutor, id: number): void {
  ex.delete(categories).where(eq(categories.id, id)).run();
}

export function setCategorySortOrder(ex: DbExecutor, id: number, sortOrder: number): void {
  ex.update(categories).set({ sortOrder, updatedAt: Date.now() }).where(eq(categories.id, id)).run();
}
