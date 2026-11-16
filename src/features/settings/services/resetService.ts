import { db, runWrite } from "@/db/client";
import { selectRows } from "@/db/tables";
import { validationError } from "@/shared/lib/errors";

import { captureToTrash } from "../../trash/services/trashService";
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
    if (mode === "everything") {
      wipeEverything(tx);
      return;
    }
    // Reset records only is undoable for 2 days (owner decision): save what it erases.
    const accounts = selectRows(tx, "accounts");
    const byOpening = new Map<number, number[]>();
    for (const account of accounts) {
      const opening = Number(account.opening_balance_minor);
      if (opening !== 0) byOpening.set(opening, [...(byOpening.get(opening) ?? []), Number(account.id)]);
    }
    const transactions = selectRows(tx, "transactions");
    captureToTrash(
      tx,
      {
        kind: "records_reset",
        title: "Reset records",
        subtitle: `${transactions.length} record(s), budgets, debts, credits and savings goals`,
      },
      {
        rows: {
          debts: selectRows(tx, "debts"),
          credits: selectRows(tx, "credits"),
          savingsGoals: selectRows(tx, "savingsGoals"),
          transactions,
          transactionEntries: selectRows(tx, "transactionEntries"),
          budgets: selectRows(tx, "budgets"),
        },
        updates: [...byOpening.entries()].map(([opening, ids]) => ({
          table: "accounts" as const,
          ids,
          set: { opening_balance_minor: opening },
        })),
      },
    );
    wipeRecordsKeepSetup(tx);
  });
}
