import { db, type DbExecutor, runWrite } from "@/db/client";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import {
  cleanNote,
  optionalLocalDate,
  requireName,
  requireNonNegativeAmount,
  requirePositiveAmount,
} from "@/shared/lib/validation";

import { findAccount } from "../../accounts/repositories/accountRepository";
import {
  deleteLedgerTransaction,
  deleteLedgerTransactionsWhere,
  findEntries,
  findLinkedTransactions,
  findTransaction,
  insertLedgerTransaction,
  replaceLedgerTransaction,
  sumLinked,
  sumLinkedByEntity,
} from "../../transactions/repositories/ledgerRepository";
import {
  dateFields,
  type MovementInput,
  requireUsableAccount,
  validateMovement,
  validateMovementEdit,
} from "../../transactions/services/transactionService";
import {
  deleteGoalRow,
  findGoal,
  insertGoal,
  listGoalRows,
  type SavingsGoalRow,
  updateGoalRow,
} from "../repositories/savingsRepository";
import { captureToTrash, snapshotRows, snapshotTransactions } from "../../trash/services/trashService";

export interface GoalView {
  id: number;
  name: string;
  icon: string;
  targetMinor: number;
  progressMinor: number;
  remainingMinor: number;
  /** 0..1 for the progress bar. */
  ratio: number;
  reached: boolean;
  closed: boolean;
  completed: boolean;
  dueDate: string | null;
  accountId: number | null;
  note: string | null;
}

/** Completed = target reached, or closed by "Withdraw everything" (docs/features/savings.md). */
function toView(row: SavingsGoalRow, progressMinor: number): GoalView {
  const reached = progressMinor >= row.targetMinor;
  const closed = row.completedAt !== null;
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    targetMinor: row.targetMinor,
    progressMinor,
    remainingMinor: Math.max(row.targetMinor - progressMinor, 0),
    ratio: Math.min(progressMinor / row.targetMinor, 1),
    reached,
    closed,
    completed: reached || closed,
    dueDate: row.dueDate,
    accountId: row.accountId,
    note: row.note,
  };
}

function progressOf(ex: DbExecutor, goalId: number): number {
  return (
    sumLinked(ex, { savingsGoalId: goalId }, ["savings_deposit"]) -
    sumLinked(ex, { savingsGoalId: goalId }, ["savings_withdraw"])
  );
}

export interface SavingsList {
  totalSavedMinor: number;
  running: GoalView[];
  completed: GoalView[];
}

export function getSavingsList(): SavingsList {
  const progress = new Map<number, number>();
  for (const row of sumLinkedByEntity(db, "savings_goal_id")) {
    const sign = row.type === "savings_deposit" ? 1 : row.type === "savings_withdraw" ? -1 : 0;
    progress.set(row.entityId, (progress.get(row.entityId) ?? 0) + sign * Number(row.total));
  }
  const views = listGoalRows(db)
    .filter((row) => row.archivedAt === null)
    .map((row) => toView(row, progress.get(row.id) ?? 0));
  return {
    totalSavedMinor: views.reduce((sum, view) => sum + view.progressMinor, 0),
    running: views.filter((view) => !view.completed),
    completed: views.filter((view) => view.completed),
  };
}

export interface SavingsDetail extends GoalView {
  accountName: string | null;
  movements: {
    transactionId: number;
    label: string;
    signedMinor: number;
    accountName: string | null;
    occurredAt: number;
    note: string | null;
  }[];
}

export function getSavingsDetail(id: number): SavingsDetail {
  const row = findGoal(db, id);
  if (!row) throw notFoundError("savings goal");
  const linked = findLinkedTransactions(db, { savingsGoalId: id });
  const entries = findEntries(
    db,
    linked.map((t) => t.id),
  );
  return {
    ...toView(row, progressOf(db, id)),
    accountName: row.accountId ? (findAccount(db, row.accountId)?.name ?? null) : null,
    movements: linked.map((t) => {
      const entry = entries.find((e) => e.transactionId === t.id);
      return {
        transactionId: t.id,
        label: t.type === "savings_deposit" ? "Deposit" : "Withdrawal",
        signedMinor: t.type === "savings_deposit" ? t.amountMinor : -t.amountMinor,
        accountName: entry ? (findAccount(db, entry.accountId)?.name ?? null) : null,
        occurredAt: t.occurredAt,
        note: t.note,
      };
    }),
  };
}

export interface GoalInput {
  name: string;
  icon: string;
  targetMinor: number | null;
  initialMinor: number | null;
  accountId: number | null;
  dueDate: string | null;
  note: string;
  occurredAt: number;
}

/** Creates a goal; a non-zero initial amount is a real deposit (owner decision, ADR-013). */
export async function createSavingsGoal(input: GoalInput): Promise<number> {
  const name = requireName(input.name, "Goal name");
  const targetMinor = requirePositiveAmount(input.targetMinor, "Goal amount");
  const initialMinor = requireNonNegativeAmount(input.initialMinor ?? 0, "Initial amount");
  const dueDate = optionalLocalDate(input.dueDate);
  const note = cleanNote(input.note);
  const dates = dateFields(input.occurredAt);
  return runWrite((tx) => {
    let accountId: number | null = null;
    if (initialMinor > 0) {
      if (input.accountId === null) {
        throw validationError("Choose the account the initial amount comes from.", "account");
      }
      accountId = requireUsableAccount(tx, input.accountId);
    } else if (input.accountId !== null) {
      accountId = requireUsableAccount(tx, input.accountId);
    }
    const goalId = insertGoal(tx, {
      name,
      icon: input.icon || "piggy-bank",
      targetMinor,
      accountId,
      startDate: dates.localDate,
      dueDate,
      note,
    });
    if (initialMinor > 0 && accountId !== null) {
      insertLedgerTransaction(
        tx,
        { type: "savings_deposit", amountMinor: initialMinor, savingsGoalId: goalId, note: "Initial amount", ...dates },
        [{ accountId, amountMinor: -initialMinor }],
      );
    }
    return goalId;
  });
}

export interface GoalForm {
  id: number;
  name: string;
  icon: string;
  targetMinor: number;
  accountId: number | null;
  dueDate: string | null;
  note: string;
}

export function getSavingsGoalForm(id: number): GoalForm {
  const row = findGoal(db, id);
  if (!row) throw notFoundError("savings goal");
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    targetMinor: row.targetMinor,
    accountId: row.accountId,
    dueDate: row.dueDate,
    note: row.note ?? "",
  };
}

export async function updateSavingsGoal(
  id: number,
  input: Omit<GoalInput, "initialMinor" | "occurredAt">,
): Promise<void> {
  const name = requireName(input.name, "Goal name");
  const targetMinor = requirePositiveAmount(input.targetMinor, "Goal amount");
  const dueDate = optionalLocalDate(input.dueDate);
  const note = cleanNote(input.note);
  return runWrite((tx) => {
    const row = findGoal(tx, id);
    if (!row) throw notFoundError("savings goal");
    const accountId =
      input.accountId === null ? null : requireUsableAccount(tx, input.accountId, "Account", [row.accountId ?? -1]);
    updateGoalRow(tx, id, { name, icon: input.icon || row.icon, targetMinor, dueDate, note, accountId });
  });
}

export async function recordSavingsDeposit(goalId: number, input: MovementInput): Promise<number> {
  return runWrite((tx) => {
    const goal = findGoal(tx, goalId);
    if (!goal || goal.archivedAt !== null) throw notFoundError("savings goal");
    if (goal.completedAt !== null) {
      throw invalidStateError("This goal is closed. Reopen it to deposit again.");
    }
    const movement = validateMovement(tx, input);
    return insertLedgerTransaction(
      tx,
      {
        type: "savings_deposit",
        amountMinor: movement.amountMinor,
        savingsGoalId: goalId,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      [{ accountId: movement.accountId, amountMinor: -movement.amountMinor }],
    );
  });
}

export async function recordSavingsWithdrawal(goalId: number, input: MovementInput): Promise<number> {
  return runWrite((tx) => {
    const goal = findGoal(tx, goalId);
    if (!goal) throw notFoundError("savings goal");
    const movement = validateMovement(tx, input);
    if (movement.amountMinor > progressOf(tx, goalId)) {
      throw validationError("You can't withdraw more than is saved in this goal.", "amount");
    }
    return insertLedgerTransaction(
      tx,
      {
        type: "savings_withdraw",
        amountMinor: movement.amountMinor,
        savingsGoalId: goalId,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      [{ accountId: movement.accountId, amountMinor: movement.amountMinor }],
    );
  });
}

/** MoneyWallet "Withdraw everything": empties a reached goal and closes it. */
export async function withdrawEverything(
  goalId: number,
  input: Omit<MovementInput, "amountMinor">,
): Promise<void> {
  return runWrite((tx) => {
    const goal = findGoal(tx, goalId);
    if (!goal) throw notFoundError("savings goal");
    const progress = progressOf(tx, goalId);
    if (progress < goal.targetMinor && goal.completedAt === null) {
      throw invalidStateError("The goal hasn't reached its target yet. Use Withdraw instead.");
    }
    if (progress > 0) {
      const movement = validateMovement(tx, { ...input, amountMinor: progress });
      insertLedgerTransaction(
        tx,
        {
          type: "savings_withdraw",
          amountMinor: progress,
          savingsGoalId: goalId,
          note: movement.note,
          occurredAt: movement.occurredAt,
          localDate: movement.localDate,
          period: movement.period,
        },
        [{ accountId: movement.accountId, amountMinor: progress }],
      );
    }
    updateGoalRow(tx, goalId, { completedAt: Date.now() });
  });
}

export async function reopenSavingsGoal(goalId: number): Promise<void> {
  return runWrite((tx) => {
    if (!findGoal(tx, goalId)) throw notFoundError("savings goal");
    updateGoalRow(tx, goalId, { completedAt: null });
  });
}

/**
 * Edits one deposit or withdrawal (including the initial deposit). The goal's
 * progress may not drop below zero as a result.
 */
export async function updateSavingsMovement(transactionId: number, input: MovementInput): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.savingsGoalId === null) throw notFoundError("savings movement");
    const movement = validateMovementEdit(tx, transactionId, input);
    const deposit = row.type === "savings_deposit";
    const oldSigned = deposit ? row.amountMinor : -row.amountMinor;
    const newSigned = deposit ? movement.amountMinor : -movement.amountMinor;
    if (progressOf(tx, row.savingsGoalId) - oldSigned + newSigned < 0) {
      throw validationError(
        deposit
          ? "This deposit is needed to cover later withdrawals; it can't be that small."
          : "You can't withdraw more than is saved in this goal.",
        "amount",
      );
    }
    replaceLedgerTransaction(
      tx,
      transactionId,
      {
        amountMinor: movement.amountMinor,
        savingsGoalId: row.savingsGoalId,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      [{ accountId: movement.accountId, amountMinor: deposit ? -movement.amountMinor : movement.amountMinor }],
    );
  });
}

/** Deletes one deposit/withdrawal unless that would leave the goal negative. */
export async function deleteSavingsMovement(transactionId: number): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.savingsGoalId === null) throw notFoundError("savings movement");
    if (row.type === "savings_deposit" && progressOf(tx, row.savingsGoalId) - row.amountMinor < 0) {
      throw invalidStateError("Deleting this deposit would leave the goal below zero. Delete a withdrawal first.");
    }
    const goal = findGoal(tx, row.savingsGoalId);
    captureToTrash(
      tx,
      {
        kind: "savings_movement",
        title: `${row.type === "savings_deposit" ? "Deposit" : "Withdrawal"} · ${goal?.name ?? "Savings"}`,
        subtitle: row.localDate,
        amountMinor: row.amountMinor,
      },
      { rows: snapshotTransactions(tx, [transactionId]) },
    );
    deleteLedgerTransaction(tx, transactionId);
  });
}

export async function deleteSavingsGoalWithHistory(id: number): Promise<void> {
  return runWrite((tx) => {
    const goal = findGoal(tx, id);
    if (!goal) throw notFoundError("savings goal");
    const linkedIds = findLinkedTransactions(tx, { savingsGoalId: id }).map((t) => t.id);
    captureToTrash(
      tx,
      { kind: "savings_goal", title: `Savings goal · ${goal.name}`, subtitle: `${linkedIds.length} movement(s)`, amountMinor: goal.targetMinor },
      { rows: { savingsGoals: snapshotRows(tx, "savingsGoals", [id]), ...snapshotTransactions(tx, linkedIds) } },
    );
    deleteLedgerTransactionsWhere(tx, { savingsGoalId: id });
    deleteGoalRow(tx, id);
  });
}
