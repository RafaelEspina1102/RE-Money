import { db, type DbExecutor, runWrite } from "@/db/client";
import type { TransactionType } from "@/db/schema";
import { toLocalDate, toPeriod } from "@/shared/lib/dates";
import { invalidStateError, notFoundError, validationError } from "@/shared/lib/errors";
import { cleanNote, requirePositiveAmount } from "@/shared/lib/validation";

import { findAccount } from "../../accounts/repositories/accountRepository";
import { findCategory } from "../../categories/repositories/categoryRepository";
import { writeSetting } from "../../settings/repositories/settingsRepository";
import {
  deleteLedgerTransaction,
  findEntries,
  findTransaction,
  insertLedgerTransaction,
  type LedgerEntry,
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

/** Validates an ordinary transaction and builds its header + signed entries. Reused by recurrences. */
export function buildOrdinaryCommand(ex: DbExecutor, input: TransactionInput, existing?: { categoryId: number | null; accountIds: number[] }) {
  const amountMinor = requirePositiveAmount(input.amountMinor);
  const note = cleanNote(input.note);
  const dates = dateFields(input.occurredAt);
  const keep = existing?.accountIds ?? [];

  if (input.type === "transfer") {
    const from = requireUsableAccount(ex, input.accountId, "From account", keep);
    const to = requireUsableAccount(ex, input.toAccountId, "To account", keep);
    if (from === to) throw validationError("Choose two different accounts.", "toAccount");
    const entries: LedgerEntry[] = [
      { accountId: from, amountMinor: -amountMinor },
      { accountId: to, amountMinor },
    ];
    return { header: { type: input.type, amountMinor, note, categoryId: null, ...dates }, entries };
  }

  const accountId = requireUsableAccount(ex, input.accountId, "Account", keep);
  if (input.categoryId === null) throw validationError("Category is required.", "category");
  const category = findCategory(ex, input.categoryId);
  if (!category) throw validationError("Category no longer exists.", "category");
  if (category.kind !== input.type) {
    throw validationError(`Choose an ${input.type} category.`, "category");
  }
  if (category.archivedAt !== null && existing?.categoryId !== category.id) {
    throw validationError("Category is archived. Choose an active category.", "category");
  }
  const signed = input.type === "income" ? amountMinor : -amountMinor;
  return {
    header: { type: input.type, amountMinor, note, categoryId: category.id, ...dates },
    entries: [{ accountId, amountMinor: signed }],
  };
}

export async function createTransaction(input: TransactionInput, idempotencyKey: string): Promise<number> {
  return runWrite((tx) => {
    const { header, entries } = buildOrdinaryCommand(tx, input);
    const id = insertLedgerTransaction(tx, { ...header, idempotencyKey }, entries);
    // Remember the account (transfer: the From account) for the next + entry. Not the category.
    writeSetting(tx, "last_account_id", String(input.accountId));
    return id;
  });
}

export async function updateTransaction(id: number, input: TransactionInput): Promise<void> {
  return runWrite((tx) => {
    const existing = findTransaction(tx, id);
    if (!existing) throw notFoundError("transaction");
    if (!isOrdinaryType(existing.type)) {
      throw invalidStateError("This record belongs to a debt, credit or savings goal. Edit it there.");
    }
    if (existing.type !== input.type) {
      throw invalidStateError("The type of a transaction can't change. Delete it and create a new one.");
    }
    const accountIds = findEntries(tx, [id]).map((entry) => entry.accountId);
    const { header, entries } = buildOrdinaryCommand(tx, input, { categoryId: existing.categoryId, accountIds });
    replaceLedgerTransaction(tx, id, header, entries);
  });
}

export async function deleteTransaction(id: number): Promise<void> {
  return runWrite((tx) => {
    const existing = findTransaction(tx, id);
    if (!existing) throw notFoundError("transaction");
    if (!isOrdinaryType(existing.type)) {
      throw invalidStateError(
        "This record belongs to a debt, credit or savings goal. Delete it from there.",
      );
    }
    const category = existing.categoryId !== null ? findCategory(tx, existing.categoryId) : undefined;
    const kindLabel = existing.type === "income" ? "Income" : existing.type === "expense" ? "Expense" : "Transfer";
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

export interface TransactionFormValues {
  type: OrdinaryType;
  amountMinor: number;
  accountId: number | null;
  toAccountId: number | null;
  categoryId: number | null;
  occurredAt: number;
  note: string;
}

export function getTransactionFormValues(id: number): TransactionFormValues {
  const row = findTransaction(db, id);
  if (!row) throw notFoundError("transaction");
  if (!isOrdinaryType(row.type)) {
    throw invalidStateError("This record is managed by its debt, credit or savings goal.");
  }
  const entries = findEntries(db, [id]);
  const negative = entries.find((entry) => entry.amountMinor < 0);
  const positive = entries.find((entry) => entry.amountMinor > 0);
  return {
    type: row.type,
    amountMinor: row.amountMinor,
    accountId: row.type === "income" ? (positive?.accountId ?? null) : (negative?.accountId ?? null),
    toAccountId: row.type === "transfer" ? (positive?.accountId ?? null) : null,
    categoryId: row.categoryId,
    occurredAt: row.occurredAt,
    note: row.note ?? "",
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
    accountId: requireUsableAccount(ex, input.accountId),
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
  const [entry] = findEntries(db, [transactionId]);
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
    accountId: requireUsableAccount(ex, input.accountId, "Account", keep),
    note: cleanNote(input.note),
    ...dateFields(input.occurredAt),
  };
}
