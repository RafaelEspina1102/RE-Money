import { db, type DbExecutor, runWrite } from "@/db/client";
import type { DebtDirection, TransactionType } from "@/db/schema";
import { todayLocalDate } from "@/shared/lib/dates";
import { compareObligations } from "@/shared/lib/obligations";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { cleanNote, optionalLocalDate, requireName, requirePositiveAmount } from "@/shared/lib/validation";

import { findAccount } from "../../accounts/repositories/accountRepository";
import {
  deleteLedgerTransaction,
  deleteLedgerTransactionsWhere,
  findEntries,
  findLinkedTransactions,
  findTransaction,
  insertLedgerTransaction,
  listDebtExtras,
  replaceLedgerTransaction,
  sumLinked,
  sumLinkedByEntity,
} from "../../transactions/repositories/ledgerRepository";
import {
  dateFields,
  type MovementInput,
  requireCashAccount,
  validateMovement,
  validateMovementEdit,
} from "../../transactions/services/transactionService";
import {
  type DebtRow,
  deleteDebtRow,
  findDebt,
  findSecurityDeposit,
  insertDebt,
  listDebtRows,
  updateDebtRow,
} from "../repositories/debtRepository";
import { debtExtraCategoryName, ensureDebtExtraCategories } from "./debtExtraService";
import { captureToTrash, snapshotRows, snapshotTransactions } from "../../trash/services/trashService";

const FUNDING_TYPE: Record<DebtDirection, TransactionType> = {
  borrowed: "debt_borrow",
  lent: "debt_lend",
};
const PAYMENT_TYPE: Record<DebtDirection, TransactionType> = {
  borrowed: "debt_repay",
  lent: "debt_collect",
};

export interface DebtView {
  id: number;
  direction: DebtDirection;
  name: string;
  icon: string;
  principalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  /** Paid/collected beyond the amount (e.g. interest). Counts as expense/income (owner decision 2026-12-03). */
  overpaidMinor: number;
  settled: boolean;
  startDate: string;
  dueDate: string | null;
  overdue: boolean;
  archived: boolean;
  note: string | null;
}

function toView(row: DebtRow, paidMinor: number, today: string): DebtView {
  const outstandingMinor = Math.max(row.principalMinor - paidMinor, 0);
  return {
    id: row.id,
    direction: row.direction,
    name: row.name,
    icon: row.icon,
    principalMinor: row.principalMinor,
    paidMinor,
    outstandingMinor,
    overpaidMinor: Math.max(paidMinor - row.principalMinor, 0),
    settled: outstandingMinor === 0,
    startDate: row.startDate,
    dueDate: row.dueDate,
    overdue: row.dueDate !== null && row.dueDate < today && outstandingMinor > 0,
    archived: row.archivedAt !== null,
    note: row.note,
  };
}

export interface DebtsList {
  payableMinor: number;
  receivableMinor: number;
  active: DebtView[];
  archived: DebtView[];
}

export function getDebtsList(): DebtsList {
  const paid = new Map<number, number>();
  for (const row of sumLinkedByEntity(db, "debt_id")) {
    if (row.type === "debt_repay" || row.type === "debt_collect") {
      paid.set(row.entityId, (paid.get(row.entityId) ?? 0) + Number(row.total));
    }
  }
  const today = todayLocalDate();
  const views = listDebtRows(db).map((row) => toView(row, paid.get(row.id) ?? 0, today));
  const active = views.filter((view) => !view.archived);
  active.sort(compareObligations);
  return {
    payableMinor: active
      .filter((view) => view.direction === "borrowed")
      .reduce((sum, view) => sum + view.outstandingMinor, 0),
    receivableMinor: active
      .filter((view) => view.direction === "lent")
      .reduce((sum, view) => sum + view.outstandingMinor, 0),
    active,
    archived: views.filter((view) => view.archived).sort(compareObligations),
  };
}

function paidFor(ex: DbExecutor, debt: DebtRow) {
  return sumLinked(ex, { debtId: debt.id }, [PAYMENT_TYPE[debt.direction]]);
}

export interface Movement {
  transactionId: number;
  type: TransactionType;
  label: string;
  amountMinor: number;
  accountName: string | null;
  occurredAt: number;
  note: string | null;
  deletable: boolean;
  /** Part of this payment that went past the debt's amount (counts as expense/income). */
  extraMinor: number;
}

export interface DebtDetail extends DebtView {
  accountName: string | null;
  hasFunding: boolean;
  /** Category the extra is counted under. */
  extraCategoryName: string;
  movements: Movement[];
}

const MOVEMENT_LABELS: Partial<Record<TransactionType, string>> = {
  debt_borrow: "Borrowed",
  debt_lend: "Lent",
  debt_repay: "Repaid",
  debt_collect: "Collected",
};

export function getDebtDetail(id: number): DebtDetail {
  const row = findDebt(db, id);
  if (!row) throw notFoundError("debt");
  const view = toView(row, paidFor(db, row), todayLocalDate());
  const linked = findLinkedTransactions(db, { debtId: id });
  const entries = findEntries(
    db,
    linked.map((t) => t.id),
  );
  const extras = listDebtExtras(db);
  const movements = linked.map<Movement>((t) => {
    const entry = entries.find((e) => e.transactionId === t.id);
    return {
      transactionId: t.id,
      type: t.type,
      label: MOVEMENT_LABELS[t.type] ?? t.type,
      amountMinor: t.amountMinor,
      accountName: entry ? (findAccount(db, entry.accountId)?.name ?? null) : null,
      occurredAt: t.occurredAt,
      note: t.note,
      deletable: t.type === PAYMENT_TYPE[row.direction],
      extraMinor: extras.get(t.id)?.extraMinor ?? 0,
    };
  });
  return {
    ...view,
    accountName: row.accountId ? (findAccount(db, row.accountId)?.name ?? null) : null,
    hasFunding: linked.some((t) => t.type === FUNDING_TYPE[row.direction]),
    extraCategoryName: debtExtraCategoryName(db, row.direction === "borrowed" ? "expense" : "income"),
    movements,
  };
}

export interface DebtInput {
  direction: DebtDirection;
  name: string;
  icon: string;
  principalMinor: number | null;
  /** Date (and time, for the funding transaction) the money changed hands. */
  occurredAt: number;
  dueDate: string | null;
  accountId: number | null;
  note: string;
}

function cleanInput(input: DebtInput) {
  if (input.direction !== "borrowed" && input.direction !== "lent") {
    throw validationError("Choose borrowing or lending.", "direction");
  }
  const principalMinor = requirePositiveAmount(input.principalMinor);
  const dates = dateFields(input.occurredAt);
  const dueDate = optionalLocalDate(input.dueDate);
  if (dueDate !== null && dueDate < dates.localDate) {
    throw validationError("The deadline can't be before the debt date.", "dueDate");
  }
  return {
    direction: input.direction,
    name: requireName(input.name, "Debt name"),
    icon: input.icon || "handshake",
    principalMinor,
    dates,
    dueDate,
    note: cleanNote(input.note),
  };
}

/** Creates the debt and, when an account is chosen, its funding transaction (architecture §10.5.4–5). */
export async function createDebt(input: DebtInput): Promise<number> {
  const clean = cleanInput(input);
  return runWrite((tx) => {
    const accountId = input.accountId === null ? null : requireCashAccount(tx, input.accountId);
    const debtId = insertDebt(tx, {
      direction: clean.direction,
      name: clean.name,
      icon: clean.icon,
      principalMinor: clean.principalMinor,
      startDate: clean.dates.localDate,
      dueDate: clean.dueDate,
      accountId,
      securedAccountId: null,
      note: clean.note,
    });
    if (accountId !== null) {
      const signed = clean.direction === "borrowed" ? clean.principalMinor : -clean.principalMinor;
      insertLedgerTransaction(
        tx,
        { type: FUNDING_TYPE[clean.direction], amountMinor: clean.principalMinor, debtId, note: clean.note, ...clean.dates },
        [{ accountId, amountMinor: signed }],
      );
    }
    return debtId;
  });
}

/** Name of a secured credit card's deposit debt. Kept in step when the card is renamed. */
export const securityDepositName = (cardName: string) => `Security deposit · ${cardName}`;

/**
 * Records a secured credit card's security deposit, inside the caller's write:
 * a `lent` debt (the bank owes it back) linked to the credit account, funded
 * from a regular account (`debt_lend`, −amount). Not an expense; it is in Cash Flow
 * like any lending, and the refund is a normal collection in Debts.
 */
export function insertSecurityDeposit(
  tx: DbExecutor,
  input: { creditAccountId: number; cardName: string; amountMinor: number | null; fromAccountId: number | null },
): number {
  const amountMinor = requirePositiveAmount(input.amountMinor);
  const accountId = requireCashAccount(
    tx,
    input.fromAccountId,
    "Paid from",
    [],
    "The deposit must come from a regular account.",
  );
  if (findAccount(tx, input.creditAccountId)?.kind !== "credit") {
    throw invalidStateError("Only a credit account can have a security deposit.");
  }
  if (findSecurityDeposit(tx, input.creditAccountId)) {
    throw invalidStateError("This credit account already has a security deposit.");
  }
  const dates = dateFields(Date.now());
  const debtId = insertDebt(tx, {
    direction: "lent",
    name: securityDepositName(input.cardName),
    icon: "landmark",
    principalMinor: amountMinor,
    startDate: dates.localDate,
    dueDate: null,
    accountId,
    securedAccountId: input.creditAccountId,
    note: null,
  });
  insertLedgerTransaction(
    tx,
    { type: "debt_lend", amountMinor, debtId, note: null, ...dates },
    [{ accountId, amountMinor: -amountMinor }],
  );
  return debtId;
}

export interface SecurityDepositView {
  debtId: number;
  name: string;
  principalMinor: number;
  /** Not yet given back by the bank. */
  outstandingMinor: number;
  fromAccountName: string | null;
  /** Refunds recorded against it. */
  collectedMinor: number;
}

export function getSecurityDeposit(ex: DbExecutor, creditAccountId: number): SecurityDepositView | null {
  const row = findSecurityDeposit(ex, creditAccountId);
  if (!row) return null;
  const collectedMinor = paidFor(ex, row);
  return {
    debtId: row.id,
    name: row.name,
    principalMinor: row.principalMinor,
    outstandingMinor: Math.max(row.principalMinor - collectedMinor, 0),
    fromAccountName: row.accountId ? (findAccount(ex, row.accountId)?.name ?? null) : null,
    collectedMinor,
  };
}

export interface DebtForm {
  id: number;
  direction: DebtDirection;
  name: string;
  icon: string;
  principalMinor: number;
  occurredAt: number;
  dueDate: string | null;
  accountId: number | null;
  note: string;
  paidMinor: number;
}

export function getDebtForm(id: number): DebtForm {
  const row = findDebt(db, id);
  if (!row) throw notFoundError("debt");
  const funding = findLinkedTransactions(db, { debtId: id }).find(
    (t) => t.type === FUNDING_TYPE[row.direction],
  );
  const [year, month, day] = row.startDate.split("-").map(Number);
  return {
    id: row.id,
    direction: row.direction,
    name: row.name,
    icon: row.icon,
    principalMinor: row.principalMinor,
    occurredAt: funding?.occurredAt ?? new Date(year, month - 1, day, 12).getTime(),
    dueDate: row.dueDate,
    accountId: row.accountId,
    note: row.note ?? "",
    paidMinor: paidFor(db, row),
  };
}

/**
 * Edits the debt and keeps its funding transaction in sync (MoneyWallet master
 * transaction). Direction and account are fixed after creation (§10.8.2).
 */
export async function updateDebt(id: number, input: DebtInput): Promise<void> {
  const clean = cleanInput(input);
  return runWrite((tx) => {
    const row = findDebt(tx, id);
    if (!row) throw notFoundError("debt");
    if (clean.direction !== row.direction) {
      throw invalidStateError("Borrowing/lending can't change after creation. Create a new debt instead.");
    }
    // Paying more than the amount is allowed, so the amount may also be edited below what was paid.
    updateDebtRow(tx, id, {
      name: clean.name,
      icon: clean.icon,
      principalMinor: clean.principalMinor,
      startDate: clean.dates.localDate,
      dueDate: clean.dueDate,
      note: clean.note,
    });
    const funding = findLinkedTransactions(tx, { debtId: id }).find(
      (t) => t.type === FUNDING_TYPE[row.direction],
    );
    if (funding) {
      const [entry] = findEntries(tx, [funding.id]);
      if (entry) {
        const signed = row.direction === "borrowed" ? clean.principalMinor : -clean.principalMinor;
        replaceLedgerTransaction(
          tx,
          funding.id,
          { amountMinor: clean.principalMinor, debtId: id, note: clean.note, ...clean.dates },
          [{ accountId: entry.accountId, amountMinor: signed }],
        );
      }
    }
    ensureDebtExtraCategories(tx);
  });
}

/**
 * Pay (borrowed) or collect (lent). Partial payments are allowed, and so is
 * paying/collecting more than what's left (owner decision 2026-11-16), e.g. interest.
 * The payment itself is not income or expense; only what goes past the debt's amount
 * is, and that split is derived (`debtExtrasSql`), so one full-amount record is stored.
 */
export async function recordDebtPayment(debtId: number, input: MovementInput): Promise<number> {
  return runWrite((tx) => {
    const debt = findDebt(tx, debtId);
    if (!debt) throw notFoundError("debt");
    const movement = validateMovement(tx, input);
    const signed = debt.direction === "borrowed" ? -movement.amountMinor : movement.amountMinor;
    const transactionId = insertLedgerTransaction(
      tx,
      {
        type: PAYMENT_TYPE[debt.direction],
        amountMinor: movement.amountMinor,
        debtId,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      [{ accountId: movement.accountId, amountMinor: signed }],
    );
    ensureDebtExtraCategories(tx);
    return transactionId;
  });
}

/** Edits one repayment/collection. Any positive amount is allowed. */
export async function updateDebtPayment(transactionId: number, input: MovementInput): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.debtId === null) throw notFoundError("payment");
    if (row.type !== "debt_repay" && row.type !== "debt_collect") {
      throw invalidStateError("The original amount is changed by editing the debt.");
    }
    const debt = findDebt(tx, row.debtId);
    if (!debt) throw notFoundError("debt");
    const movement = validateMovementEdit(tx, transactionId, input);
    const signed = debt.direction === "borrowed" ? -movement.amountMinor : movement.amountMinor;
    replaceLedgerTransaction(
      tx,
      transactionId,
      {
        amountMinor: movement.amountMinor,
        debtId: debt.id,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      [{ accountId: movement.accountId, amountMinor: signed }],
    );
    ensureDebtExtraCategories(tx);
  });
}

/** Deletes one repayment/collection. The funding transaction is removed only with the debt. */
export async function deleteDebtPayment(transactionId: number): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.debtId === null) throw notFoundError("payment");
    if (row.type !== "debt_repay" && row.type !== "debt_collect") {
      throw invalidStateError("The original amount is changed by editing the debt.");
    }
    const debt = findDebt(tx, row.debtId);
    captureToTrash(
      tx,
      {
        kind: "debt_payment",
        title: `${row.type === "debt_repay" ? "Repayment" : "Collection"} · ${debt?.name ?? "Debt"}`,
        subtitle: row.localDate,
        amountMinor: row.amountMinor,
      },
      { rows: snapshotTransactions(tx, [transactionId]) },
    );
    deleteLedgerTransaction(tx, transactionId);
  });
}

export async function setDebtArchived(id: number, archived: boolean): Promise<void> {
  return runWrite((tx) => {
    if (!findDebt(tx, id)) throw notFoundError("debt");
    updateDebtRow(tx, id, { archivedAt: archived ? Date.now() : null });
  });
}

/** Owner-only destructive delete: the debt and all linked transactions, atomically. */
export async function deleteDebtWithHistory(id: number): Promise<void> {
  return runWrite((tx) => {
    const debt = findDebt(tx, id);
    if (!debt) throw notFoundError("debt");
    const linkedIds = findLinkedTransactions(tx, { debtId: id }).map((t) => t.id);
    captureToTrash(
      tx,
      {
        kind: "debt",
        title: `Debt · ${debt.name}`,
        subtitle: `${debt.direction === "borrowed" ? "Borrowed" : "Lent"} · ${linkedIds.length} record(s)`,
        amountMinor: debt.principalMinor,
      },
      { rows: { debts: snapshotRows(tx, "debts", [id]), ...snapshotTransactions(tx, linkedIds) } },
    );
    deleteLedgerTransactionsWhere(tx, { debtId: id });
    deleteDebtRow(tx, id);
  });
}
