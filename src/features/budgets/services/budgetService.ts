import { db, runWrite } from "@/db/client";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { requireNonNegativeAmount } from "@/shared/lib/validation";

import { findCategory, listCategories } from "../../categories/repositories/categoryRepository";
import {
  deleteBudgetRow,
  expenseByRootCategory,
  findBudget,
  listBudgetPeriods,
  listBudgetsForPeriod,
  upsertBudget,
} from "../repositories/budgetRepository";
import { captureToTrash, snapshotRows } from "../../trash/services/trashService";

export interface BudgetLine {
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  archived: boolean;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  /** spent / limit, can exceed 1. */
  ratio: number;
}

export interface UnbudgetedLine {
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  spentMinor: number;
}

export interface BudgetOverview {
  totalBudgetMinor: number;
  totalSpentMinor: number;
  unbudgetedSpentMinor: number;
  budgeted: BudgetLine[];
  unbudgeted: UnbudgetedLine[];
  hasExpenseCategories: boolean;
}

export function getBudgetOverview(period: string): BudgetOverview {
  const categories = listCategories(db).filter((row) => row.kind === "expense" && row.parentId === null);
  const limits = new Map(listBudgetsForPeriod(db, period).map((row) => [row.categoryId, row.limitMinor]));
  const spent = expenseByRootCategory(db, period);
  const budgeted: BudgetLine[] = [];
  const unbudgeted: UnbudgetedLine[] = [];
  for (const category of categories) {
    const limit = limits.get(category.id);
    const spentMinor = spent.get(category.id) ?? 0;
    const archived = category.archivedAt !== null;
    if (limit !== undefined) {
      budgeted.push({
        categoryId: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        archived,
        limitMinor: limit,
        spentMinor,
        remainingMinor: limit - spentMinor,
        ratio: limit > 0 ? spentMinor / limit : spentMinor > 0 ? Infinity : 0,
      });
    } else if (!archived || spentMinor > 0) {
      unbudgeted.push({
        categoryId: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        spentMinor,
      });
    }
  }
  return {
    totalBudgetMinor: budgeted.reduce((sum, line) => sum + line.limitMinor, 0),
    totalSpentMinor: budgeted.reduce((sum, line) => sum + line.spentMinor, 0),
    unbudgetedSpentMinor: unbudgeted.reduce((sum, line) => sum + line.spentMinor, 0),
    budgeted,
    unbudgeted,
    hasExpenseCategories: categories.some((category) => category.archivedAt === null),
  };
}

export function getBudgetLimit(categoryId: number, period: string): number | null {
  return findBudget(db, categoryId, period)?.limitMinor ?? null;
}

export async function setBudget(categoryId: number, period: string, limitMinor: number | null): Promise<void> {
  if (limitMinor === null) throw validationError("Enter a limit.", "amount");
  requireNonNegativeAmount(limitMinor, "Limit");
  return runWrite((tx) => {
    const category = findCategory(tx, categoryId);
    if (!category) throw notFoundError("category");
    if (category.kind !== "expense") throw invalidStateError("Only expense categories can have a budget.");
    if (category.parentId !== null) {
      throw invalidStateError("Budgets are set on the parent category; it includes its subcategories.");
    }
    upsertBudget(tx, categoryId, period, limitMinor);
  });
}

export async function removeBudget(categoryId: number, period: string): Promise<void> {
  return runWrite((tx) => {
    const budget = findBudget(tx, categoryId, period);
    if (!budget) return;
    const category = findCategory(tx, categoryId);
    captureToTrash(
      tx,
      { kind: "budget", title: `Budget · ${category?.name ?? "Category"}`, subtitle: period, amountMinor: budget.limitMinor },
      { rows: { budgets: snapshotRows(tx, "budgets", [budget.id]) } },
    );
    deleteBudgetRow(tx, categoryId, period);
  });
}

export interface BudgetPeriodOption {
  period: string;
  count: number;
  totalMinor: number;
}

/** Months that have budgets, newest first, excluding the target month. */
export function getCopySources(targetPeriod: string): BudgetPeriodOption[] {
  return listBudgetPeriods(db)
    .filter((row) => row.period !== targetPeriod)
    .map((row) => ({ period: row.period, count: Number(row.count), totalMinor: Number(row.total) }));
}

/**
 * Copies limits from any month into the target month in one transaction.
 * `overwrite = false` keeps limits the target already has (merge).
 */
export async function copyBudgets(fromPeriod: string, toPeriod: string, overwrite: boolean): Promise<number> {
  if (fromPeriod === toPeriod) throw validationError("Choose a different month to copy from.");
  return runWrite((tx) => {
    const existing = new Set(listBudgetsForPeriod(tx, toPeriod).map((row) => row.categoryId));
    let copied = 0;
    for (const row of listBudgetsForPeriod(tx, fromPeriod)) {
      const category = findCategory(tx, row.categoryId);
      if (!category || category.archivedAt !== null) continue;
      if (existing.has(row.categoryId) && !overwrite) continue;
      upsertBudget(tx, row.categoryId, toPeriod, row.limitMinor);
      copied += 1;
    }
    return copied;
  });
}

export function targetHasBudgets(period: string): boolean {
  return listBudgetsForPeriod(db, period).length > 0;
}
