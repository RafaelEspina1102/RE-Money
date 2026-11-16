import { db, runWrite } from "@/db/client";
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
  replaceLedgerTransaction,
  sumLinked,
  sumLinkedByEntity,
} from "../../transactions/repositories/ledgerRepository";
import {
  type MovementInput,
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

export interface CreditView {
  id: number;
  name: string;
  icon: string;
  owedMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  settled: boolean;
  dueDate: string | null;
  overdue: boolean;
  archived: boolean;
  note: string | null;
}

function toView(row: CreditRow, paidMinor: number, today: string): CreditView {
  const outstandingMinor = Math.max(row.initialOwedMinor - paidMinor, 0);
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    owedMinor: row.initialOwedMinor,
    paidMinor,
    outstandingMinor,
    settled: outstandingMinor === 0,
    dueDate: row.dueDate,
    overdue: row.dueDate !== null && row.dueDate < today && outstandingMinor > 0,
    archived: row.archivedAt !== null,
    note: row.note,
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
  }[];
}

export function getCreditDetail(id: number): CreditDetail {
  const row = findCredit(db, id);
  if (!row) throw notFoundError("credit");
  const linked = findLinkedTransactions(db, { creditId: id });
  const entries = findEntries(
    db,
    linked.map((t) => t.id),
  );
  return {
    ...toView(row, paidFor(db, id), todayLocalDate()),
    movements: linked.map((t) => {
      const entry = entries.find((e) => e.transactionId === t.id);
      return {
        transactionId: t.id,
        label: "Paid",
        amountMinor: t.amountMinor,
        accountName: entry ? (findAccount(db, entry.accountId)?.name ?? null) : null,
        occurredAt: t.occurredAt,
        note: t.note,
        deletable: true,
      };
    }),
  };
}

export interface CreditInput {
  name: string;
  icon: string;
  owedMinor: number | null;
  dueDate: string | null;
  note: string;
}

function cleanInput(input: CreditInput) {
  return {
    name: requireName(input.name, "Credit name"),
    icon: input.icon || "credit-card",
    initialOwedMinor: requirePositiveAmount(input.owedMinor, "Amount to be paid"),
    dueDate: optionalLocalDate(input.dueDate),
    note: cleanNote(input.note),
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
  };
}

/** Recording a credit moves no cash; only payments are transactions (§8.2.7). */
export async function createCredit(input: CreditInput): Promise<number> {
  const clean = cleanInput(input);
  return runWrite((tx) => insertCredit(tx, clean));
}

export async function updateCredit(id: number, input: CreditInput): Promise<void> {
  const clean = cleanInput(input);
  return runWrite((tx) => {
    if (!findCredit(tx, id)) throw notFoundError("credit");
    if (clean.initialOwedMinor < paidFor(tx, id)) {
      throw validationError("The amount can't be less than what was already paid.", "amount");
    }
    updateCreditRow(tx, id, clean);
  });
}

export async function recordCreditPayment(creditId: number, input: MovementInput): Promise<number> {
  return runWrite((tx) => {
    const credit = findCredit(tx, creditId);
    if (!credit) throw notFoundError("credit");
    const movement = validateMovement(tx, input);
    const outstanding = credit.initialOwedMinor - paidFor(tx, creditId);
    if (outstanding <= 0) throw invalidStateError("This credit is already paid off.");
    if (movement.amountMinor > outstanding) {
      throw validationError("The amount is more than what is left to pay.", "amount");
    }
    return insertLedgerTransaction(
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
      [{ accountId: movement.accountId, amountMinor: -movement.amountMinor }],
    );
  });
}

export async function updateCreditPayment(transactionId: number, input: MovementInput): Promise<void> {
  return runWrite((tx) => {
    const row = findTransaction(tx, transactionId);
    if (!row || row.type !== "credit_payment" || row.creditId === null) throw notFoundError("payment");
    const credit = findCredit(tx, row.creditId);
    if (!credit) throw notFoundError("credit");
    const movement = validateMovementEdit(tx, transactionId, input);
    const room = credit.initialOwedMinor - (paidFor(tx, credit.id) - row.amountMinor);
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
      [{ accountId: movement.accountId, amountMinor: -movement.amountMinor }],
    );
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
    captureToTrash(
      tx,
      { kind: "credit", title: `Credit · ${credit.name}`, subtitle: `${linkedIds.length} payment(s)`, amountMinor: credit.initialOwedMinor },
      { rows: { credits: snapshotRows(tx, "credits", [id]), ...snapshotTransactions(tx, linkedIds) } },
    );
    deleteLedgerTransactionsWhere(tx, { creditId: id });
    deleteCreditRow(tx, id);
  });
}
