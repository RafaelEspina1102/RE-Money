import { db, runWrite } from "@/db/client";
import { validationError } from "@/shared/lib/errors";

import { countRows, wipeEverything, wipeRecordsKeepSetup } from "../repositories/resetRepository";

export type ResetMode = "everything" | "records";

/** The word the user must type; guards against an accidental tap. */
export const RESET_CONFIRMATION = "RESET";

export interface ResetPreview {
  accounts: number;
  categories: number;
  transactions: number;
  budgets: number;
  debts: number;
  credits: number;
  savingsGoals: number;
  recurrences: number;
}

export function getResetPreview(): ResetPreview {
  const rows = countRows(db);
  return {
    accounts: rows.accounts,
    categories: rows.categories,
    transactions: rows.transactions,
    budgets: rows.budgets,
    debts: rows.debts,
    credits: rows.credits,
    savingsGoals: rows.savings_goals,
    recurrences: rows.recurrences,
  };
}

/**
 * Starts budgeting over in one atomic transaction.
 * - `records`: keeps accounts (at 0) and categories; erases records, budgets,
 *   debts, credits and savings goals.
 * - `everything`: fresh-install state, including settings.
 */
export async function resetData(mode: ResetMode, confirmation: string): Promise<void> {
  if (confirmation.trim().toUpperCase() !== RESET_CONFIRMATION) {
    throw validationError(`Type ${RESET_CONFIRMATION} to confirm.`, "confirmation");
  }
  return runWrite((tx) => {
    if (mode === "everything") wipeEverything(tx);
    else wipeRecordsKeepSetup(tx);
  });
}
