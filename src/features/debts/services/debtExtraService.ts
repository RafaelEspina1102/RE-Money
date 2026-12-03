import { type DbExecutor, runWrite } from "@/db/client";
import type { CategoryKind } from "@/db/schema";

import { findCategory, insertCategory, listCategories } from "../../categories/repositories/categoryRepository";
import { readAllSettings, writeSetting } from "../../settings/repositories/settingsRepository";
import { DEBT_EXTRA_CATEGORY_SETTING, listDebtExtras } from "../../transactions/repositories/ledgerRepository";

/** Created when first needed. Found again by ID, so the user may rename or restyle them. */
const DEFAULTS: Record<CategoryKind, { name: string; icon: string; color: string }> = {
  expense: { name: "Debt interest", icon: "hand-coins", color: "#E53935" },
  income: { name: "Lending interest", icon: "hand-coins", color: "#43A047" },
};

function savedCategory(ex: DbExecutor, kind: CategoryKind) {
  const id = Number(readAllSettings(ex)[DEBT_EXTRA_CATEGORY_SETTING[kind]]);
  const category = Number.isInteger(id) && id > 0 ? findCategory(ex, id) : undefined;
  return category?.kind === kind ? category : undefined;
}

/** Name of the category extras go to (the default name until it has been created). */
export function debtExtraCategoryName(ex: DbExecutor, kind: CategoryKind): string {
  return savedCategory(ex, kind)?.name ?? DEFAULTS[kind].name;
}

/**
 * Makes sure extras that exist have their automatic category (owner decision
 * 2026-12-03). Call inside `runWrite` after anything that can create an extra.
 */
export function ensureDebtExtraCategories(ex: DbExecutor): void {
  const kinds = new Set([...listDebtExtras(ex).values()].map((extra) => extra.type));
  for (const kind of kinds) {
    if (savedCategory(ex, kind)) continue;
    const { name, icon, color } = DEFAULTS[kind];
    const sameName = listCategories(ex).find(
      (row) => row.kind === kind && row.archivedAt === null && row.name.toLowerCase() === name.toLowerCase(),
    );
    const id = sameName?.id ?? insertCategory(ex, { name, kind, icon, color, parentId: null, showInReports: true });
    writeSetting(ex, DEBT_EXTRA_CATEGORY_SETTING[kind], String(id));
  }
}

/** Runs on app open, for debts overpaid before extras were counted. */
export async function prepareDebtExtras(): Promise<void> {
  return runWrite((tx) => ensureDebtExtraCategories(tx));
}
