import { db, type DbExecutor, runWrite } from "@/db/client";
import { todayLocalDate } from "@/shared/lib/dates";
import { compareObligations } from "@/shared/lib/obligations";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { type PlanView, planOf, totalToPay } from "@/shared/lib/installments";
import {
  cleanNote,
  cleanPlan,
  optionalLocalDate,
  type PlanInput,
  requireName,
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
  type LedgerEntry,
  listExtras,
  replaceLedgerTransaction,
  sumLinked,
  sumLinkedByEntity,
} from "../../transactions/repositories/ledgerRepository";
import {
  buildOrdinaryCommand,
  type MovementInput,
  insertOrdinaryTransaction,
  validateMovement,
  validateMovementEdit,
} from "../../transactions/services/transactionService";
import {
  type CreditRow,
  deleteCreditRow,
  findCredit,
  insertCredit,
  listCreditRows,
  updateCreditRow,
} from "../repositories/creditRepository";
import { captureToTrash, snapshotRows, snapshotTransactions } from "../../trash/services/trashService";
import { ensureDebtExtraCategories } from "../../debts/services/debtExtraService";
import { syncCreditPaymentEntries } from "./creditEntrySync";

export interface CreditView {
  id: number;
  name: string;
  icon: string;
  /** The price / amount spent. */
  owedMinor: number;
  /** What has to be paid in all: the plan's total (price + interest), or the amount. */
  totalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  settled: boolean;
  /** The deadline, or with a plan the next installment's due date (the last one once paid). */
  dueDate: string | null;
  overdue: boolean;
  /** Installment plan (owner decision 2026-12-11), or null. */
  plan: PlanView | null;
  archived: boolean;
  note: string | null;
  /** Credit account it was spent/transferred from (payments replenish it); null for a hand-entered credit. */
  accountId: number | null;
  accountName: string | null;
  /** How it was created: from a credit-account expense or transfer, or entered by hand. */
  source: "expense" | "transfer" | null;
}

function sourceKind(ex: DbExecutor, row: CreditRow): CreditView["source"] {
  if (row.sourceTransactionId === null) return null;
  const type = findTransaction(ex, row.sourceTransactionId)?.type;
  return type === "expense" || type === "transfer" ? type : null;
}

function toView(row: CreditRow, paidMinor: number, today: string, ex: DbExecutor = db): CreditView {
  const totalMinor = totalToPay(row, row.initialOwedMinor);
  const outstandingMinor = Math.max(totalMinor - paidMinor, 0);
  const plan = planOf(row, row.initialOwedMinor, paidMinor);
  const dueDate = plan ? (plan.next?.dueDate ?? plan.finalDate) : row.dueDate;
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    owedMinor: row.initialOwedMinor,
    totalMinor,
    paidMinor,
    outstandingMinor,
    settled: outstandingMinor === 0,
    dueDate,
    overdue: dueDate !== null && dueDate < today && outstandingMinor > 0,
    plan,
    archived: row.archivedAt !== null,
    note: row.note,
    accountId: row.accountId,
    accountName: row.accountId !== null ? (findAccount(ex, row.accountId)?.name ?? null) : null,
    source: sourceKind(ex, row),
  };
}

export interface CreditsList {
  outstandingMinor: number;
  active: CreditView[];
  archived: CreditView[];
}

export function getCreditsList(): CreditsList {
  const paid = new Map<number, number>();
  for (const row of sumLinkedByEntity(db, "credit_id")) {
    if (row.type === "credit_payment") paid.set(row.entityId, Number(row.total));
  }
  const today = todayLocalDate();
  const views = listCreditRows(db).map((row) => toView(row, paid.get(row.id) ?? 0, today));
  const active = views.filter((view) => !view.archived);
  // Same order as debts: open first, nearest deadline, lowest amount left, name.
  active.sort(compareObligations);
  return {
    outstandingMinor: active.reduce((sum, view) => sum + view.outstandingMinor, 0),
    active,
    archived: views.filter((view) => view.archived),
  };
}

const paidFor = (ex: Parameters<typeof sumLinked>[0], id: number) =>
  sumLinked(ex, { creditId: id }, ["credit_payment"]);

export interface CreditDetail extends CreditView {
  movements: {
    transactionId: number;
    label: string;
    amountMinor: number;
    accountName: string | null;
    occurredAt: number;
    note: string | null;
    deletable: boolean;
    /** The expense/transfer that created a credit-account credit (edit it with the credit). */
    isSource: boolean;
    /** Interest share of this payment (counted as expense). */
    interestMinor: number;
  }[];
}

export function getCreditDetail(id: number): CreditDetail {
  const row = findCredit(db, id);
  if (!row) throw notFoundError("credit");
  const linked = findLinkedTransactions(db, { creditId: id });
  const source = row.sourceTransactionId !== null ? findTransaction(db, row.sourceTransactionId) : undefined;
  const all = source ? [source, ...linked] : linked;
  const entries = findEntries(
    db,
    all.map((t) => t.id),
  );
  const view = toView(row, paidFor(db, id), todayLocalDate());
  const extras = listExtras(db);
  return {
    ...view,
    movements: all.map((t) => {
      // The account money left: the paying account, or the credit account for the source.
      const entry = entries.find((e) => e.transactionId === t.id && e.amountMinor < 0);
      const isSource = t.id === source?.id;
      return {
        transactionId: t.id,
        label: isSource ? (t.type === "transfer" ? "Transferred" : "Spent") : "Paid",
        amountMinor: t.amountMinor,
        accountName: entry ? (findAccount(db, entry.accountId)?.name ?? null) : null,
        occurredAt: t.occurredAt,
        note: t.note,
        // The expense/transfer that created the credit goes with the credit itself.
        deletable: !isSource,
        isSource,
        interestMinor: isSource ? 0 : (extras.get(t.id)?.extraMinor ?? 0),
      };
    }),
  };
}

export interface CreditInput {
  name: string;
  icon: string;
  owedMinor: number | null;
  /** Deadline, or with a plan the first installment's due date. */
  dueDate: string | null;
  note: string;
  /** Installment plan; null/undefined = none. */
  plan?: PlanInput | null;
}

function cleanInput(input: CreditInput) {
  const initialOwedMinor = requirePositiveAmount(input.owedMinor, "Amount to be paid");
  const dueDate = optionalLocalDate(input.dueDate);
  return {
    name: requireName(input.name, "Credit name"),
    icon: input.icon || "credit-card",
    initialOwedMinor,
    dueDate,
    note: cleanNote(input.note),
    ...cleanPlan(input.plan, initialOwedMinor, dueDate),
  };
}

export interface CreditForm {
  id: number;
  name: string;
  icon: string;
  owedMinor: number;
  dueDate: string | null;
  note: string;
  paidMinor: number;
  source: "expense" | "transfer" | null;
  accountName: string | null;
  installmentCount: number | null;
  /** Plan total to pay, or null when it is the amount. */
  totalMinor: number | null;
}

export function getCreditForm(id: number): CreditForm {
  const row = findCredit(db, id);
  if (!row) throw notFoundError("credit");
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    owedMinor: row.initialOwedMinor,
    dueDate: row.dueDate,
    note: row.note ?? "",
    paidMinor: paidFor(db, id),
    source: sourceKind(db, row),
    accountName: row.accountId !== null ? (findAccount(db, row.accountId)?.name ?? null) : null,
    installmentCount: row.installmentCount,
    totalMinor: row.totalMinor,
  };
}

/** Recording a hand-entered credit moves no cash; only payments are transactions (§8.2.7). */
export async function createCredit(input: CreditInput): Promise<number> {
  const clean = cleanInput(input);
  return runWrite((tx) => insertCredit(tx, clean));
}

export interface CreditPurchaseInput {
  mode: "expense" | "transfer";
  /** The credit account the money comes from. */
  creditAccountId: number | null;
  /** Expense only. */
  categoryId: number | null;
  /** Transfer only: the regular account that receives the money. */
  toAccountId: number | null;
  amountMinor: number | null;
  /** Deadline, or with a plan the first installment's due date. */
  dueDate: string | null;
  note: string;
  plan?: PlanInput | null;
}

/**
 * Debt → Credit → Add credit (owner rule 2026-11-19): spends (expense) or
 * transfers from a credit account now. The expense/transfer shows in Records
 * and the credit is created with it, exactly as if it was entered with +.
 */
export async function createCreditPurchase(input: CreditPurchaseInput): Promise<number> {
  const dueDate = optionalLocalDate(input.dueDate);
  return runWrite((tx) => {
    if (input.creditAccountId === null) throw validationError("Choose a credit account.", "account");
    if (findAccount(tx, input.creditAccountId)?.kind !== "credit") {
      throw validationError("Choose a credit account.", "account");
    }
    const command = buildOrdinaryCommand(tx, {
      type: input.mode,
      amountMinor: input.amountMinor,
      accountId: input.creditAccountId,
      toAccountId: input.mode === "transfer" ? input.toAccountId : null,
      categoryId: input.mode === "expense" ? input.categoryId : null,
      occurredAt: Date.now(),
      note: input.note,
    });
    const { creditId } = insertOrdinaryTransaction(tx, command, {}, dueDate, input.plan);
    if (creditId === null) throw invalidStateError("The credit could not be created.");
    return creditId;
  });
}

export async function updateCredit(id: number, input: CreditInput): Promise<void> {
  const clean = cleanInput(input);
  return runWrite((tx) => {
    const row = findCredit(tx, id);
    if (!row) throw notFoundError("credit");
    if (totalToPay(clean, clean.initialOwedMinor) < paidFor(tx, id)) {
      throw validationError(
        clean.installmentCount !== null
          ? "The total to pay can't be less than what was already paid."
          : "The amount can't be less than what was already paid.",
        "amount",
      );
    }
    if (row.sourceTransactionId !== null) {
      // Keep the expense/transfer that created it the same amount (like a debt's funding).
      const source = findTransaction(tx, row.sourceTransactionId);
      if (source && source.amountMinor !== clean.initialOwedMinor) {
        const entries: LedgerEntry[] = findEntries(tx, [source.id]).map((entry) => ({
          accountId: entry.accountId,
          amountMinor: entry.amountMinor < 0 ? -clean.initialOwedMinor : clean.initialOwedMinor,
        }));
        replaceLedgerTransaction(
          tx,
          source.id,
          {
            amountMinor: clean.initialOwedMinor,
            categoryId: source.categoryId,
            note: source.note,
            occurredAt: source.occurredAt,
            localDate: source.localDate,
            period: source.period,
          },
          entries,
        );
      }
      // Its name and icon come from the category / destination account.
      updateCreditRow(tx, id, {
        initialOwedMinor: clean.initialOwedMinor,
        dueDate: clean.dueDate,
        note: clean.note,
        installmentCount: clean.installmentCount,
        totalMinor: clean.totalMinor,
      });
    } else {
      updateCreditRow(tx, id, clean);
    }
    // A new amount or plan changes every payment's interest share.
    syncCreditPaymentEntries(tx, id);
    ensureDebtExtraCategories(tx);
  });
}

/** Payment entries: money leaves the paying account and, for a credit-account credit, goes back to it. */
function paymentEntries(credit: CreditRow, accountId: number, amountMinor: number): LedgerEntry[] {
  const entries: LedgerEntry[] = [{ accountId, amountMinor: -amountMinor }];
  if (credit.accountId !== null) entries.push({ accountId: credit.accountId, amountMinor });
  return entries;
}

export async function recordCreditPayment(creditId: number, input: MovementInput): Promise<number> {
  return runWrite((tx) => {
    const credit = findCredit(tx, creditId);
    if (!credit) throw notFoundError("credit");
    const movement = validateMovement(tx, input);
    const outstanding = totalToPay(credit, credit.initialOwedMinor) - paidFor(tx, creditId);
    if (outstanding <= 0) throw invalidStateError("This credit is already paid off.");
    if (movement.amountMinor > outstanding) {
      throw validationError("The amount is more than what is left to pay.", "amount");
    }
    const transactionId = insertLedgerTransaction(
      tx,
      {
        type: "credit_payment",
        amountMinor: movement.amountMinor,
        creditId,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      paymentEntries(credit, movement.accountId, movement.amountMinor),
    );
    syncCreditPaymentEntries(tx, creditId);
    ensureDebtExtraCategories(tx);
    return transactionId;
  });
}

export async function updateCreditPayment(transactionId: number, input: MovementInput): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.type !== "credit_payment" || row.creditId === null) throw notFoundError("payment");
    const credit = findCredit(tx, row.creditId);
    if (!credit) throw notFoundError("credit");
    const movement = validateMovementEdit(tx, transactionId, input);
    const room = totalToPay(credit, credit.initialOwedMinor) - (paidFor(tx, credit.id) - row.amountMinor);
    if (movement.amountMinor > room) {
      throw validationError("The amount is more than what is left to pay.", "amount");
    }
    replaceLedgerTransaction(
      tx,
      transactionId,
      {
        amountMinor: movement.amountMinor,
        creditId: credit.id,
        note: movement.note,
        occurredAt: movement.occurredAt,
        localDate: movement.localDate,
        period: movement.period,
      },
      paymentEntries(credit, movement.accountId, movement.amountMinor),
    );
    syncCreditPaymentEntries(tx, credit.id);
    ensureDebtExtraCategories(tx);
  });
}

export async function deleteCreditPayment(transactionId: number): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.type !== "credit_payment") throw notFoundError("payment");
    const credit = row.creditId !== null ? findCredit(tx, row.creditId) : undefined;
    captureToTrash(
      tx,
      { kind: "credit_payment", title: `Credit payment · ${credit?.name ?? "Credit"}`, subtitle: row.localDate, amountMinor: row.amountMinor },
      { rows: snapshotTransactions(tx, [transactionId]) },
    );
    deleteLedgerTransaction(tx, transactionId);
    if (credit) syncCreditPaymentEntries(tx, credit.id);
  });
}

export async function setCreditArchived(id: number, archived: boolean): Promise<void> {
  return runWrite((tx) => {
    if (!findCredit(tx, id)) throw notFoundError("credit");
    updateCreditRow(tx, id, { archivedAt: archived ? Date.now() : null });
  });
}

export async function deleteCreditWithHistory(id: number): Promise<void> {
  return runWrite((tx) => {
    const credit = findCredit(tx, id);
    if (!credit) throw notFoundError("credit");
    const linkedIds = findLinkedTransactions(tx, { creditId: id }).map((t) => t.id);
    // A credit-account credit also removes the expense/transfer that created it.
    const sourceId =
      credit.sourceTransactionId !== null && findTransaction(tx, credit.sourceTransactionId) ? credit.sourceTransactionId : null;
    const allIds = sourceId !== null ? [sourceId, ...linkedIds] : linkedIds;
    captureToTrash(
      tx,
      { kind: "credit", title: `Credit · ${credit.name}`, subtitle: `${linkedIds.length} payment(s)`, amountMinor: credit.initialOwedMinor },
      { rows: { credits: snapshotRows(tx, "credits", [id]), ...snapshotTransactions(tx, allIds) } },
    );
    deleteLedgerTransactionsWhere(tx, { creditId: id });
    if (sourceId !== null) deleteLedgerTransaction(tx, sourceId);
    deleteCreditRow(tx, id);
  });
}
