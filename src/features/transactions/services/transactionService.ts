import { db, type DbExecutor, runWrite } from "@/db/client";
import type { TransactionType } from "@/db/schema";
import { addMonthsToLocalDate, toLocalDate, todayLocalDate, toPeriod, withLocalDate } from "@/shared/lib/dates";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { cleanNote, cleanPlan, type PlanInput, requirePositiveAmount } from "@/shared/lib/validation";

import { findAccount } from "../../accounts/repositories/accountRepository";
import { findCategory } from "../../categories/repositories/categoryRepository";
import { findCreditBySource, insertCredit } from "../../credits/repositories/creditRepository";
import { writeSetting } from "../../settings/repositories/settingsRepository";
import {
  deleteLedgerTransaction,
  findEntries,
  findTransaction,
  insertLedgerTransaction,
  type LedgerEntry,
  type LedgerHeader,
  replaceLedgerTransaction,
} from "../repositories/ledgerRepository";
import { captureToTrash, snapshotTransactions } from "../../trash/services/trashService";

export type OrdinaryType = "income" | "expense" | "transfer";

export const ORDINARY_TYPES: readonly TransactionType[] = ["income", "expense", "transfer"];

export function isOrdinaryType(type: TransactionType): type is OrdinaryType {
  return ORDINARY_TYPES.includes(type);
}

export interface TransactionInput {
  type: OrdinaryType;
  amountMinor: number | null;
  /** Income/expense account, or transfer source. */
  accountId: number | null;
  /** Transfer destination. */
  toAccountId: number | null;
  categoryId: number | null;
  occurredAt: number;
  note: string;
  /**
   * + screen only: pay a credit-account expense/transfer in installments
   * (owner decision 2026-12-11). `firstDue` is the first installment's due date.
   */
  installments?: (PlanInput & { firstDue: string | null }) | null;
  /**
   * Income/expense only: other regular accounts paying (or receiving) part of the amount
   * (owner decision 2026-12-11). `accountId` takes the rest.
   */
  splits?: SplitInput[] | null;
}

/** Another account's part of a shared income/expense. */
export interface SplitInput {
  accountId: number | null;
  amountMinor: number | null;
}

/** Converts a timestamp to the stored date fields. Exported for linked features. */
export function dateFields(occurredAt: number) {
  if (!Number.isFinite(occurredAt)) throw validationError("Date and time are required.", "date");
  const localDate = toLocalDate(new Date(occurredAt));
  return { occurredAt, localDate, period: toPeriod(localDate) };
}

/**
 * Validates an account for a new movement. Archived accounts are rejected,
 * except when an edit keeps the account it already had (architecture §12.3).
 */
export function requireUsableAccount(
  ex: DbExecutor,
  accountId: number | null,
  label = "Account",
  keepIds: number[] = [],
): number {
  if (accountId === null) throw validationError(`${label} is required.`, "account");
  const account = findAccount(ex, accountId);
  if (!account) throw validationError(`${label} no longer exists.`, "account");
  if (account.archivedAt !== null && !keepIds.includes(accountId)) {
    throw validationError(`${label} is archived. Choose an active account.`, "account");
  }
  return accountId;
}

/**
 * Like `requireUsableAccount`, but rejects credit accounts. Credit accounts can
 * only be spent from (expense) or transferred from; income, transfers into them,
 * and debt/credit/savings movements need a regular account.
 */
export function requireCashAccount(
  ex: DbExecutor,
  accountId: number | null,
  label = "Account",
  keepIds: number[] = [],
  reason = "A credit account can't be used here. Choose a regular account.",
): number {
  const id = requireUsableAccount(ex, accountId, label, keepIds);
  if (findAccount(ex, id)?.kind === "credit") throw validationError(reason, "account");
  return id;
}

/** Default credit deadline: one month after `from` (`YYYY-MM-DD`). */
export const defaultCreditDeadline = (from: string = todayLocalDate()) => addMonthsToLocalDate(from, 1);

/** Validates an ordinary transaction and builds its header + signed entries. Reused by recurrences. */
export function buildOrdinaryCommand(ex: DbExecutor, input: TransactionInput, existing?: { categoryId: number | null; accountIds: number[] }) {
  const amountMinor = requirePositiveAmount(input.amountMinor);
  const note = cleanNote(input.note);
  const dates = dateFields(input.occurredAt);
  const keep = existing?.accountIds ?? [];

  const splits = input.splits ?? [];
  if (input.type === "transfer") {
    if (splits.length) throw validationError("A transfer can't be shared between accounts.", "account");
    const from = requireUsableAccount(ex, input.accountId, "From account", keep);
    const to = requireCashAccount(
      ex,
      input.toAccountId,
      "To account",
      keep,
      "You can't transfer into a credit account. Pay its credits in Debt → Credit instead.",
    );
    if (from === to) throw validationError("Choose two different accounts.", "toAccount");
    const entries: LedgerEntry[] = [
      { accountId: from, amountMinor: -amountMinor },
      { accountId: to, amountMinor },
    ];
    return { header: { type: input.type, amountMinor, note, categoryId: null, ...dates }, entries };
  }

  const accountId =
    input.type === "income"
      ? requireCashAccount(ex, input.accountId, "Account", keep, "Income can't go into a credit account.")
      : requireUsableAccount(ex, input.accountId, "Account", keep);
  if (input.categoryId === null) throw validationError("Category is required.", "category");
  const category = findCategory(ex, input.categoryId);
  if (!category) throw validationError("Category no longer exists.", "category");
  if (category.kind !== input.type) {
    throw validationError(`Choose an ${input.type} category.`, "category");
  }
  if (category.archivedAt !== null && existing?.categoryId !== category.id) {
    throw validationError("Category is archived. Choose an active category.", "category");
  }
  // Shared record (owner decision 2026-12-11): regular accounts only; the first account pays the rest.
  const parts = splits.map((split, index) => ({
    accountId: requireCashAccount(
      ex,
      split.accountId,
      `Account ${index + 2}`,
      keep,
      "A credit account pays alone. Only regular accounts can share a record.",
    ),
    amountMinor: requirePositiveAmount(split.amountMinor, "Each account's part"),
  }));
  let restMinor = amountMinor;
  if (parts.length) {
    const first = findAccount(ex, accountId);
    if (first?.kind === "credit") {
      throw validationError("A credit account pays alone. Only regular accounts can share a record.", "account");
    }
    const ids = [accountId, ...parts.map((part) => part.accountId)];
    if (new Set(ids).size !== ids.length) throw validationError("Choose a different account for each part.", "account");
    restMinor = amountMinor - parts.reduce((sum, part) => sum + part.amountMinor, 0);
    if (restMinor <= 0) {
      throw validationError(
        `The other accounts must add up to less than the total, so ${first?.name ?? "the first account"} pays the rest.`,
        "amount",
      );
    }
  }
  const sign = input.type === "income" ? 1 : -1;
  return {
    header: { type: input.type, amountMinor, note, categoryId: category.id, ...dates },
    // The first account's entry goes first: reading the record back finds it by entry order.
    entries: [
      { accountId, amountMinor: sign * restMinor },
      ...parts.map((part) => ({ accountId: part.accountId, amountMinor: sign * part.amountMinor })),
    ],
  };
}

type OrdinaryCommand = ReturnType<typeof buildOrdinaryCommand>;

/**
 * Creates the credit for an expense or transfer paid from a credit account
 * (owner rule 2026-11-19): expense → named after the category; transfer →
 * "Transfer to <account>". Does nothing for other accounts. Must run inside `runWrite`.
 */
export function createCreditForSource(
  ex: DbExecutor,
  transactionId: number,
  command: OrdinaryCommand,
  dueDate: string | null,
  plan?: PlanInput | null,
): number | null {
  const { header, entries } = command;
  const source = header.type === "income" ? undefined : entries.find((entry) => entry.amountMinor < 0);
  const account = source ? findAccount(ex, source.accountId) : undefined;
  if (!account || account.kind !== "credit") {
    if (plan) throw validationError("Installments are only for spending or transferring from a credit account.", "installments");
    return null;
  }
  let name: string;
  let icon: string;
  if (header.type === "expense") {
    const category = header.categoryId !== null ? findCategory(ex, header.categoryId) : undefined;
    name = category?.name ?? "Expense";
    icon = category?.icon ?? "credit-card";
  } else {
    const to = entries.find((entry) => entry.amountMinor > 0);
    name = `Transfer to ${(to && findAccount(ex, to.accountId)?.name) || "account"}`;
    icon = "arrow-left-right";
  }
  return insertCredit(ex, {
    name,
    icon,
    initialOwedMinor: header.amountMinor,
    dueDate,
    note: header.note,
    accountId: account.id,
    sourceTransactionId: transactionId,
    ...cleanPlan(plan, header.amountMinor, dueDate),
  });
}

/**
 * Inserts an ordinary transaction; when its money comes from a credit account,
 * also creates the matching credit. `dueDate` defaults to one month after today.
 */
export function insertOrdinaryTransaction(
  ex: DbExecutor,
  command: OrdinaryCommand,
  extra: Partial<LedgerHeader> = {},
  dueDate: string | null = defaultCreditDeadline(),
  plan?: PlanInput | null,
): { transactionId: number; creditId: number | null } {
  const transactionId = insertLedgerTransaction(ex, { ...command.header, ...extra }, command.entries);
  return { transactionId, creditId: createCreditForSource(ex, transactionId, command, dueDate, plan) };
}

const CREDIT_OWNED = "This record belongs to a credit. Open it in Debt → Credit to edit or delete it.";

export async function createTransaction(input: TransactionInput, idempotencyKey: string): Promise<number> {
  return runWrite((tx) => {
    const command = buildOrdinaryCommand(tx, input);
    const plan = input.installments ?? null;
    const { transactionId: id } = insertOrdinaryTransaction(
      tx,
      command,
      { idempotencyKey },
      plan ? plan.firstDue : defaultCreditDeadline(),
      plan,
    );
    // Remember the account (transfer: the From account) for the next + entry. Not the category.
    writeSetting(tx, "last_account_id", String(input.accountId));
    return id;
  });
}

/**
 * A record Records may change: an income, expense or transfer that doesn't belong to a debt,
 * credit or savings goal, and isn't a card purchase owned by its credit.
 */
function requireOwnRecord(ex: DbExecutor, id: number, action: "edit" | "delete") {
  const existing = findTransaction(ex, id);
  if (!existing) throw notFoundError("transaction");
  if (!isOrdinaryType(existing.type)) {
    throw invalidStateError(
      action === "edit"
        ? "This record belongs to a debt, credit or savings goal. Edit it there."
        : "This record belongs to a debt, credit or savings goal. Delete it from there.",
    );
  }
  if (findCreditBySource(ex, id)) throw invalidStateError(CREDIT_OWNED);
  return { ...existing, type: existing.type };
}

/** Replaces one record inside the caller's transaction. Shared by the edit form and bulk changes. */
export function applyTransactionUpdate(tx: DbExecutor, id: number, input: TransactionInput): void {
  const existing = requireOwnRecord(tx, id, "edit");
  if (existing.type !== input.type) {
    throw invalidStateError("The type of a transaction can't change. Delete it and create a new one.");
  }
  const accountIds = findEntries(tx, [id]).map((entry) => entry.accountId);
  const command = buildOrdinaryCommand(tx, input, { categoryId: existing.categoryId, accountIds });
  replaceLedgerTransaction(tx, id, command.header, command.entries);
  // Moved onto a credit account: it now needs its credit.
  createCreditForSource(tx, id, command, defaultCreditDeadline());
}

export async function updateTransaction(id: number, input: TransactionInput): Promise<void> {
  return runWrite((tx) => applyTransactionUpdate(tx, id, input));
}

const kindLabelOf = (type: OrdinaryType) => (type === "income" ? "Income" : type === "expense" ? "Expense" : "Transfer");

export async function deleteTransaction(id: number): Promise<void> {
  return runWrite((tx) => {
    const existing = requireOwnRecord(tx, id, "delete");
    const category = existing.categoryId !== null ? findCategory(tx, existing.categoryId) : undefined;
    const kindLabel = kindLabelOf(existing.type);
    captureToTrash(
      tx,
      {
        kind: "transaction",
        title: category ? `${kindLabel} · ${category.name}` : kindLabel,
        subtitle: existing.note ? `${existing.localDate} · ${existing.note}` : existing.localDate,
        amountMinor: existing.amountMinor,
      },
      { rows: snapshotTransactions(tx, [id]) },
    );
    deleteLedgerTransaction(tx, id);
  });
}

function uniqueIds(ids: number[]): number[] {
  const unique = [...new Set(ids)].filter((id) => Number.isSafeInteger(id));
  if (unique.length === 0) throw validationError("Select at least one record.");
  return unique;
}

/**
 * Records → select → Delete (owner request 2026-12-11). All or nothing, and one bin entry
 * ("N records"), so one Undo brings them all back. Returns how many were deleted.
 */
export async function bulkDeleteTransactions(ids: number[]): Promise<number> {
  const unique = uniqueIds(ids);
  if (unique.length === 1) {
    await deleteTransaction(unique[0]);
    return 1;
  }
  return runWrite((tx) => {
    const dates = unique.map((id) => requireOwnRecord(tx, id, "delete").localDate).sort();
    const first = dates[0];
    const last = dates[dates.length - 1];
    captureToTrash(
      tx,
      {
        kind: "transaction",
        title: `${unique.length} records`,
        subtitle: first === last ? first : `${first} – ${last}`,
        amountMinor: null,
      },
      { rows: snapshotTransactions(tx, unique) },
    );
    for (const id of unique) deleteLedgerTransaction(tx, id);
    return unique.length;
  });
}

export const SHARED_BULK_ACCOUNT = "Records paid from several accounts can't change account all at once; edit them one at a time.";

/** One change applied to every selected record. */
export type BulkChange = { categoryId: number } | { accountId: number } | { localDate: string };

/**
 * Records → select → Category / Account / Date (owner request 2026-12-11). Each record goes
 * through the same checks as the edit form (`applyTransactionUpdate`), all in one transaction:
 * if one fails, nothing changes. Not undoable, like single edits. Returns how many changed.
 */
export async function bulkUpdateTransactions(ids: number[], change: BulkChange): Promise<number> {
  const unique = uniqueIds(ids);
  if ("localDate" in change && !/^\d{4}-\d{2}-\d{2}$/.test(change.localDate)) {
    throw validationError("Choose a date.", "date");
  }
  return runWrite((tx) => {
    const records = unique.map((id) => {
      requireOwnRecord(tx, id, "edit");
      return { id, values: readTransactionValues(tx, id) };
    });
    const types = new Set(records.map((record) => record.values.type));
    if ("categoryId" in change && (types.has("transfer") || types.size > 1)) {
      throw validationError("Choose only expenses or only incomes to change their category.", "category");
    }
    if ("accountId" in change && types.has("transfer")) {
      throw validationError("Transfers have two accounts; change them one at a time.", "account");
    }
    if ("accountId" in change && records.some((record) => record.values.splits.length > 0)) {
      throw validationError(SHARED_BULK_ACCOUNT, "account");
    }
    for (const { id, values } of records) {
      const input: TransactionInput = { ...values };
      if ("categoryId" in change) input.categoryId = change.categoryId;
      else if ("accountId" in change) input.accountId = change.accountId;
      else input.occurredAt = withLocalDate(values.occurredAt, change.localDate);
      applyTransactionUpdate(tx, id, input);
    }
    return records.length;
  });
}

export interface TransactionFormValues {
  type: OrdinaryType;
  amountMinor: number;
  accountId: number | null;
  toAccountId: number | null;
  categoryId: number | null;
  occurredAt: number;
  note: string;
  /** Other accounts of a shared income/expense, with their parts (positive). */
  splits: { accountId: number; amountMinor: number }[];
}

export function getTransactionFormValues(id: number): TransactionFormValues {
  return readTransactionValues(db, id);
}

/** A record's form values, read through `ex` (bulk changes read them inside their transaction). */
function readTransactionValues(ex: DbExecutor, id: number): TransactionFormValues {
  const row = findTransaction(ex, id);
  if (!row) throw notFoundError("transaction");
  if (!isOrdinaryType(row.type) || findCreditBySource(ex, id)) {
    throw invalidStateError("This record is managed by its debt, credit or savings goal.");
  }
  const entries = findEntries(ex, [id]);
  const negative = entries.find((entry) => entry.amountMinor < 0);
  const positive = entries.find((entry) => entry.amountMinor > 0);
  // Shared income/expense: the first entry is the account that pays the rest.
  const shared = row.type !== "transfer" && entries.length > 1;
  return {
    type: row.type,
    amountMinor: row.amountMinor,
    accountId: shared
      ? entries[0].accountId
      : row.type === "income"
        ? (positive?.accountId ?? null)
        : (negative?.accountId ?? null),
    toAccountId: row.type === "transfer" ? (positive?.accountId ?? null) : null,
    categoryId: row.categoryId,
    occurredAt: row.occurredAt,
    note: row.note ?? "",
    splits: shared
      ? entries.slice(1).map((entry) => ({ accountId: entry.accountId, amountMinor: Math.abs(entry.amountMinor) }))
      : [],
  };
}

/** Shared input for debt/credit/savings money movements (the "payment card"). */
export interface MovementInput {
  amountMinor: number | null;
  accountId: number | null;
  occurredAt: number;
  note: string;
}

/** Validates a linked movement and returns its clean parts. Must run inside `runWrite`. */
export function validateMovement(ex: DbExecutor, input: MovementInput) {
  return {
    amountMinor: requirePositiveAmount(input.amountMinor),
    accountId: requireCashAccount(ex, input.accountId),
    note: cleanNote(input.note),
    ...dateFields(input.occurredAt),
  };
}

export interface MovementFormValues {
  transactionId: number;
  type: TransactionType;
  amountMinor: number;
  accountId: number | null;
  occurredAt: number;
  note: string;
  debtId: number | null;
  creditId: number | null;
  savingsGoalId: number | null;
}

/** Current values of a linked movement, for its owner's edit form. */
export function getMovementFormValues(transactionId: number): MovementFormValues {
  const row = findTransaction(db, transactionId);
  if (!row) throw notFoundError("record");
  // Credit payments may also have a + entry on the credit account they replenish.
  const entries = findEntries(db, [transactionId]);
  const entry = entries.find((e) => e.amountMinor < 0) ?? entries[0];
  return {
    transactionId,
    type: row.type,
    amountMinor: row.amountMinor,
    accountId: entry?.accountId ?? null,
    occurredAt: row.occurredAt,
    note: row.note ?? "",
    debtId: row.debtId,
    creditId: row.creditId,
    savingsGoalId: row.savingsGoalId,
  };
}

/**
 * Validates an edited linked movement. The account it already uses may stay even
 * if it has since been archived (architecture §12.3).
 */
export function validateMovementEdit(ex: DbExecutor, transactionId: number, input: MovementInput) {
  const keep = findEntries(ex, [transactionId]).map((entry) => entry.accountId);
  return {
    amountMinor: requirePositiveAmount(input.amountMinor),
    accountId: requireCashAccount(ex, input.accountId, "Account", keep),
    note: cleanNote(input.note),
    ...dateFields(input.occurredAt),
  };
}
