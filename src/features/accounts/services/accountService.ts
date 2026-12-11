import { db, type DbExecutor, runWrite } from "@/db/client";
import { todayLocalDate } from "@/shared/lib/dates";
import { notFoundError, validationError } from "@/shared/lib/errors";
import { requireName } from "@/shared/lib/validation";

import {
  accountBalancesAsOf,
  countAccountEntries,
  deleteLedgerTransactionsWhere,
  findLinkedTransactions,
} from "../../transactions/repositories/ledgerRepository";
import {
  getSecurityDeposit,
  insertSecurityDeposit,
  securityDepositName,
  type SecurityDepositView,
} from "../../debts/services/debtService";
import { deleteDebtRow, updateDebtRow } from "../../debts/repositories/debtRepository";
import { countRecurrencesUsingAccount } from "../../recurrences/repositories/recurrenceRepository";
import {
  deleteAccountRow,
  findAccount,
  insertAccount,
  isActiveAccountNameTaken,
  listAccounts,
  setAccountSortOrder,
  updateAccountRow,
} from "../repositories/accountRepository";
import { type MoveDirection, moveInList } from "@/shared/lib/reorder";
import { captureToTrash, snapshotRows, snapshotTransactions } from "../../trash/services/trashService";
import { sql } from "drizzle-orm";
import type { AccountKind } from "@/db/schema";

export interface AccountView {
  id: number;
  name: string;
  icon: string;
  color: string;
  kind: AccountKind;
  /** Regular account: starting balance. Credit account: the credit limit. */
  openingBalanceMinor: number;
  /** Regular account: money in it. Credit account: credit still available. */
  balanceMinor: number;
  /** Secured credit account: security deposit the bank still holds (0 if none or refunded). */
  depositMinor: number;
  archived: boolean;
}

export interface AccountsList {
  /** Active regular accounts. */
  active: AccountView[];
  /** Active credit accounts. */
  credit: AccountView[];
  archived: AccountView[];
}

export function getAccountsList(): AccountsList {
  const balances = accountBalancesAsOf(db, todayLocalDate());
  const views = listAccounts(db).map<AccountView>((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    kind: row.kind,
    openingBalanceMinor: row.openingBalanceMinor,
    balanceMinor: balances.get(row.id) ?? 0,
    depositMinor: row.kind === "credit" ? (getSecurityDeposit(db, row.id)?.outstandingMinor ?? 0) : 0,
    archived: row.archivedAt !== null,
  }));
  return {
    active: views.filter((view) => !view.archived && view.kind === "cash"),
    credit: views.filter((view) => !view.archived && view.kind === "credit"),
    archived: views.filter((view) => view.archived),
  };
}

export interface AccountOption {
  id: number;
  name: string;
  icon: string;
  color: string;
  balanceMinor: number;
  kind: AccountKind;
}

/** Active accounts for pickers (regular first, then credit). Archived accounts are never offered. */
export function getAccountOptions(kind?: AccountKind): AccountOption[] {
  const list = getAccountsList();
  const rows = kind === "cash" ? list.active : kind === "credit" ? list.credit : [...list.active, ...list.credit];
  return rows.map(({ id, name, icon, color, balanceMinor, kind: accountKind }) => ({
    id,
    name,
    icon,
    color,
    balanceMinor,
    kind: accountKind,
  }));
}

export interface AccountForm {
  id: number;
  name: string;
  icon: string;
  color: string;
  kind: AccountKind;
  openingBalanceMinor: number;
  archived: boolean;
  openedOn: string;
  hasEntries: boolean;
  /** Secured credit account: its security deposit (a lending in Debts). */
  deposit: SecurityDepositView | null;
}

/**
 * Transactions, recurrences, or a security deposit the bank has already (partly)
 * given back: then the account is archived instead of deleted.
 */
function usageCount(ex: DbExecutor, id: number): number {
  const refunded = getSecurityDeposit(ex, id)?.collectedMinor ?? 0;
  return countAccountEntries(ex, id) + countRecurrencesUsingAccount(ex, id) + (refunded > 0 ? 1 : 0);
}

export function getAccountForm(id: number): AccountForm {
  const row = findAccount(db, id);
  if (!row) throw notFoundError("account");
  const entries = usageCount(db, id);
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    kind: row.kind,
    openingBalanceMinor: row.openingBalanceMinor,
    archived: row.archivedAt !== null,
    openedOn: row.openedOn,
    hasEntries: entries > 0,
    deposit: row.kind === "credit" ? getSecurityDeposit(db, id) : null,
  };
}

export interface AccountInput {
  name: string;
  icon: string;
  color: string;
  /** Regular account: starting balance. Credit account: the credit limit (> 0). */
  openingBalanceMinor: number;
  /**
   * Secured credit account only: the security deposit and the regular account it
   * is paid from. Can be added when creating the account or later, once.
   */
  securityDeposit?: { amountMinor: number | null; fromAccountId: number | null } | null;
}

function validate(input: AccountInput, kind: AccountKind): AccountInput {
  if (!Number.isSafeInteger(input.openingBalanceMinor)) {
    throw validationError(kind === "credit" ? "Credit limit is not valid." : "Initial amount is not valid.", "amount");
  }
  if (kind === "credit" && input.openingBalanceMinor <= 0) {
    throw validationError("Enter a credit limit greater than zero.", "amount");
  }
  return { ...input, name: requireName(input.name, "Account name") };
}

/** `kind` is chosen once: a regular account can't become a credit account later, or the reverse. */
export async function createAccount(input: AccountInput & { kind?: AccountKind }): Promise<number> {
  const kind = input.kind === "credit" ? "credit" : "cash";
  const clean = validate(input, kind);
  return runWrite((tx) => {
    if (isActiveAccountNameTaken(tx, clean.name)) {
      throw validationError("An account with this name already exists.", "name");
    }
    const id = insertAccount(tx, {
      name: clean.name,
      icon: clean.icon,
      color: clean.color,
      openingBalanceMinor: clean.openingBalanceMinor,
      kind,
      openedOn: todayLocalDate(),
    });
    if (kind === "credit" && input.securityDeposit) {
      insertSecurityDeposit(tx, { creditAccountId: id, cardName: clean.name, ...input.securityDeposit });
    }
    return id;
  });
}

export async function updateAccount(id: number, input: AccountInput): Promise<void> {
  return runWrite((tx) => {
    const row = findAccount(tx, id);
    if (!row) throw notFoundError("account");
    const clean = validate(input, row.kind);
    if (isActiveAccountNameTaken(tx, clean.name, id)) {
      throw validationError("An account with this name already exists.", "name");
    }
    // Owner decision (2026-11-15): the starting balance stays editable after transactions
    // exist. Balances are derived, so every month from `opened_on` re-derives automatically.
    updateAccountRow(tx, id, {
      name: clean.name,
      icon: clean.icon,
      color: clean.color,
      openingBalanceMinor: clean.openingBalanceMinor,
    });
    if (row.kind !== "credit") return;
    const deposit = getSecurityDeposit(tx, id);
    if (deposit && deposit.name === securityDepositName(row.name) && clean.name !== row.name) {
      updateDebtRow(tx, deposit.debtId, { name: securityDepositName(clean.name) });
    }
    if (!deposit && input.securityDeposit) {
      insertSecurityDeposit(tx, { creditAccountId: id, cardName: clean.name, ...input.securityDeposit });
    }
  });
}

/** Hard-deletes an unused account; archives one that has history. */
export async function deleteOrArchiveAccount(id: number): Promise<"deleted" | "archived"> {
  return runWrite((tx) => {
    const row = findAccount(tx, id);
    if (!row) throw notFoundError("account");
    // Used by a recurrence counts as history: archive so the template keeps its account.
    if (usageCount(tx, id) === 0) {
      // Links that ON DELETE SET NULL would clear are saved so Undo can put them back.
      const goals = tx.all<{ id: number }>(sql`SELECT id FROM savings_goals WHERE account_id = ${id}`).map((r) => r.id);
      const debtIds = tx.all<{ id: number }>(sql`SELECT id FROM debts WHERE account_id = ${id}`).map((r) => r.id);
      // An unused secured card goes together with its deposit, which gives the money back.
      const deposit = getSecurityDeposit(tx, id);
      const depositTransactionIds = deposit
        ? findLinkedTransactions(tx, { debtId: deposit.debtId }).map((t) => t.id)
        : [];
      captureToTrash(
        tx,
        { kind: "account", title: `Account · ${row.name}`, amountMinor: row.openingBalanceMinor },
        {
          rows: {
            accounts: snapshotRows(tx, "accounts", [id]),
            ...(deposit
              ? { debts: snapshotRows(tx, "debts", [deposit.debtId]), ...snapshotTransactions(tx, depositTransactionIds) }
              : {}),
          },
          updates: [
            { table: "savings_goals", ids: goals, set: { account_id: id } },
            { table: "debts", ids: debtIds, set: { account_id: id } },
          ],
        },
      );
      if (deposit) {
        deleteLedgerTransactionsWhere(tx, { debtId: deposit.debtId });
        deleteDebtRow(tx, deposit.debtId);
      }
      deleteAccountRow(tx, id);
      return "deleted" as const;
    }
    captureToTrash(
      tx,
      { kind: "archive", title: `Account archived · ${row.name}`, hidden: true },
      { rows: {}, updates: [{ table: "accounts", ids: [id], set: { archived_at: null } }] },
    );
    updateAccountRow(tx, id, { archivedAt: Date.now() });
    return "archived" as const;
  });
}

export async function restoreAccount(id: number): Promise<void> {
  return runWrite((tx) => {
    const row = findAccount(tx, id);
    if (!row) throw notFoundError("account");
    if (isActiveAccountNameTaken(tx, row.name, id)) {
      throw validationError("Another active account already uses this name. Rename it first.");
    }
    updateAccountRow(tx, id, { archivedAt: null });
  });
}

/**
 * Moves an active account one place up or down within its section (regular or
 * credit accounts) in the Accounts tab and every account picker. All active
 * accounts are renumbered 1..n, regular ones first.
 */
export async function moveAccount(id: number, direction: MoveDirection): Promise<void> {
  return runWrite((tx) => {
    const active = listAccounts(tx).filter((row) => row.archivedAt === null);
    const row = active.find((account) => account.id === id);
    if (!row) return;
    const section = active.filter((account) => account.kind === row.kind).map((account) => account.id);
    const moved = moveInList(section, id, direction);
    if (!moved) return;
    const cash = row.kind === "cash" ? moved : active.filter((a) => a.kind === "cash").map((a) => a.id);
    const credit = row.kind === "credit" ? moved : active.filter((a) => a.kind === "credit").map((a) => a.id);
    [...cash, ...credit].forEach((accountId, index) => setAccountSortOrder(tx, accountId, index + 1));
  });
}
