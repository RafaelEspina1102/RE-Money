import { db, runWrite } from "@/db/client";
import type { CategoryKind } from "@/db/schema";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { requireName } from "@/shared/lib/validation";

import { countCategoryUsage } from "../../transactions/repositories/ledgerRepository";
import { countRecurrencesUsingCategory } from "../../recurrences/repositories/recurrenceRepository";
import {
  type CategoryRow,
  countBudgets,
  countChildren,
  deleteCategoryRow,
  findCategory,
  insertCategory,
  isActiveCategoryNameTaken,
  listCategories,
  setCategorySortOrder,
  updateCategoryRow,
} from "../repositories/categoryRepository";
import { type MoveDirection, moveInList } from "@/shared/lib/reorder";
import { captureToTrash, snapshotRows } from "../../trash/services/trashService";

export interface CategoryView {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  parentId: number | null;
  showInReports: boolean;
  archived: boolean;
  children: CategoryView[];
}

function toView(row: CategoryRow): CategoryView {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    icon: row.icon,
    color: row.color,
    parentId: row.parentId,
    showInReports: row.showInReports,
    archived: row.archivedAt !== null,
    children: [],
  };
}

/** Builds the one-level tree. Children whose parent is missing become roots. */
function buildTree(rows: CategoryRow[]): CategoryView[] {
  const views = new Map(rows.map((row) => [row.id, toView(row)]));
  const roots: CategoryView[] = [];
  for (const view of views.values()) {
    const parent = view.parentId !== null ? views.get(view.parentId) : undefined;
    if (parent) parent.children.push(view);
    else roots.push(view);
  }
  return roots;
}

export interface CategoriesList {
  income: CategoryView[];
  expense: CategoryView[];
  archived: CategoryView[];
}

export function getCategoriesList(): CategoriesList {
  const rows = listCategories(db);
  const active = rows.filter((row) => row.archivedAt === null);
  const tree = buildTree(active);
  return {
    income: tree.filter((node) => node.kind === "income"),
    expense: tree.filter((node) => node.kind === "expense"),
    archived: rows.filter((row) => row.archivedAt !== null).map(toView),
  };
}

export interface CategoryOption {
  id: number;
  name: string;
  icon: string;
  color: string;
  depth: 0 | 1;
  parentName: string | null;
}

/** Active categories of one kind, parents followed by their children. */
export function getCategoryOptions(kind: CategoryKind): CategoryOption[] {
  const tree = buildTree(
    listCategories(db).filter((row) => row.archivedAt === null && row.kind === kind),
  );
  return tree.flatMap((parent) => [
    { id: parent.id, name: parent.name, icon: parent.icon, color: parent.color, depth: 0 as const, parentName: null },
    ...parent.children.map((child) => ({
      id: child.id,
      name: child.name,
      icon: child.icon,
      color: child.color,
      depth: 1 as const,
      parentName: parent.name,
    })),
  ]);
}

/** Possible parents: active top-level categories of the same kind, excluding `excludeId`. */
export function getParentOptions(kind: CategoryKind, excludeId?: number): CategoryOption[] {
  return listCategories(db)
    .filter(
      (row) =>
        row.kind === kind && row.archivedAt === null && row.parentId === null && row.id !== excludeId,
    )
    .map((row) => ({
      id: row.id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      depth: 0 as const,
      parentName: null,
    }));
}

export interface CategoryForm {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  parentId: number | null;
  showInReports: boolean;
  archived: boolean;
  inUse: boolean;
  hasChildren: boolean;
}

export function getCategoryForm(id: number): CategoryForm {
  const row = findCategory(db, id);
  if (!row) throw notFoundError("category");
  const usage = countCategoryUsage(db, id) + countBudgets(db, id) + countRecurrencesUsingCategory(db, id);
  return {
    ...toView(row),
    inUse: usage > 0,
    hasChildren: countChildren(db, id) > 0,
  };
}

export interface CategoryInput {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  parentId: number | null;
  showInReports: boolean;
}

/** MoneyWallet rules: one level of nesting, same kind as the parent. */
function checkParent(
  tx: Parameters<typeof findCategory>[0],
  kind: CategoryKind,
  parentId: number | null,
  selfId?: number,
) {
  if (parentId === null) return;
  if (parentId === selfId) throw validationError("A category can't be its own parent.", "parent");
  const parent = findCategory(tx, parentId);
  if (!parent || parent.archivedAt !== null) {
    throw validationError("The parent category is not available.", "parent");
  }
  if (parent.kind !== kind) {
    throw validationError("The parent must be the same kind (income or expense).", "parent");
  }
  if (parent.parentId !== null) {
    throw validationError("Subcategories can't have their own subcategories.", "parent");
  }
  if (selfId !== undefined && countChildren(tx, selfId) > 0) {
    throw validationError("This category has subcategories, so it can't become one.", "parent");
  }
}

export async function createCategory(input: CategoryInput): Promise<number> {
  const name = requireName(input.name, "Category name");
  if (input.kind !== "income" && input.kind !== "expense") {
    throw validationError("Choose income or expense.", "kind");
  }
  return runWrite((tx) => {
    if (isActiveCategoryNameTaken(tx, input.kind, name)) {
      throw validationError(`An ${input.kind} category with this name already exists.`, "name");
    }
    checkParent(tx, input.kind, input.parentId);
    return insertCategory(tx, { ...input, name });
  });
}

export async function updateCategory(id: number, input: Omit<CategoryInput, "kind">): Promise<void> {
  const name = requireName(input.name, "Category name");
  return runWrite((tx) => {
    const row = findCategory(tx, id);
    if (!row) throw notFoundError("category");
    if (isActiveCategoryNameTaken(tx, row.kind, name, id)) {
      throw validationError(`An ${row.kind} category with this name already exists.`, "name");
    }
    checkParent(tx, row.kind, input.parentId, id);
    if (input.parentId !== null && countBudgets(tx, id) > 0) {
      throw invalidStateError("Budgeted categories must stay top-level. Remove its budgets first.");
    }
    updateCategoryRow(tx, id, { ...input, name });
  });
}

/** Deletes an unused, childless category; otherwise archives it. */
export async function deleteOrArchiveCategory(id: number): Promise<"deleted" | "archived"> {
  return runWrite((tx) => {
    const row = findCategory(tx, id);
    if (!row) throw notFoundError("category");
    const used =
      countCategoryUsage(tx, id) + countBudgets(tx, id) + countChildren(tx, id) + countRecurrencesUsingCategory(tx, id) > 0;
    if (!used) {
      captureToTrash(
        tx,
        { kind: "category", title: `${row.kind === "income" ? "Income" : "Expense"} category · ${row.name}` },
        { rows: { categories: snapshotRows(tx, "categories", [id]) } },
      );
      deleteCategoryRow(tx, id);
      return "deleted" as const;
    }
    captureToTrash(
      tx,
      { kind: "archive", title: `Category archived · ${row.name}`, hidden: true },
      { rows: {}, updates: [{ table: "categories", ids: [id], set: { archived_at: null } }] },
    );
    updateCategoryRow(tx, id, { archivedAt: Date.now() });
    return "archived" as const;
  });
}

export async function restoreCategory(id: number): Promise<void> {
  return runWrite((tx) => {
    const row = findCategory(tx, id);
    if (!row) throw notFoundError("category");
    if (isActiveCategoryNameTaken(tx, row.kind, row.name, id)) {
      throw validationError("Another active category already uses this name. Rename it first.");
    }
    const parent = row.parentId !== null ? findCategory(tx, row.parentId) : undefined;
    updateCategoryRow(tx, id, {
      archivedAt: null,
      // An archived parent can't hold an active child; restore it as top-level.
      parentId: parent && parent.archivedAt === null ? row.parentId : null,
    });
  });
}

/**
 * Moves a category one place up or down among its siblings: same kind and the
 * same parent (top-level categories together; subcategories within their parent).
 * Pickers, Analysis lists and Budget follow this order.
 */
export async function moveCategory(id: number, direction: MoveDirection): Promise<void> {
  return runWrite((tx) => {
    const row = findCategory(tx, id);
    if (!row) throw notFoundError("category");
    const all = listCategories(tx).filter((c) => c.archivedAt === null);
    const activeIds = new Set(all.map((c) => c.id));
    // A child whose parent is archived is shown top-level, so it moves with the top level.
    const effectiveParent = (c: CategoryRow) => (c.parentId !== null && activeIds.has(c.parentId) ? c.parentId : null);
    const siblings = all.filter((c) => c.kind === row.kind && effectiveParent(c) === effectiveParent(row)).map((c) => c.id);
    const next = moveInList(siblings, id, direction);
    if (!next) return;
    next.forEach((categoryId, index) => setCategorySortOrder(tx, categoryId, index + 1));
  });
}
