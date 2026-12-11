import { sql } from "drizzle-orm";

import { db, type DbExecutor, runWrite } from "@/db/client";
import { findIntegrityViolations } from "@/db/diagnostics";
import type { TrashKind } from "@/db/schema";
import { type DataTableKey, INSERT_ORDER, insertRows, selectRows, type StoredRow } from "@/db/tables";
import { invalidStateError, notFoundError } from "@/shared/lib/errors";

import { ensureDebtExtraCategories } from "../../debts/services/debtExtraService";
import { syncAllCreditPaymentEntries } from "../../credits/services/creditEntrySync";
import {
  deleteAllTrash,
  deleteExpiredTrash,
  deleteTrashRow,
  findTrash,
  insertTrash,
  listTrash,
  newestTrash,
  type TrashRow,
} from "../repositories/trashRepository";

/** How long deleted items stay restorable (owner decision 2026-11-16). */
export const TRASH_TTL_MS = 2 * 24 * 60 * 60 * 1000;
/** How long the Undo bar stays up after a delete. */
export const UNDO_WINDOW_MS = 8_000;

type UpdatableTable = "accounts" | "categories" | "debts" | "credits" | "savings_goals" | "transactions" | "recurrences";

/** A column fix-up re-applied on restore, e.g. a goal's default account or a cleared link. */
export interface TrashUpdate {
  table: UpdatableTable;
  ids: number[];
  set: Record<string, string | number | null>;
}

export interface TrashPayload {
  rows: Partial<Record<DataTableKey, StoredRow[]>>;
  updates?: TrashUpdate[];
}

export interface TrashMeta {
  kind: TrashKind;
  title: string;
  subtitle?: string | null;
  amountMinor?: number | null;
  hidden?: boolean;
}

/**
 * Saves rows to the bin. Call inside the owning service's `runWrite`, BEFORE
 * deleting them, so the copy and the delete commit (or fail) together.
 */
export function captureToTrash(ex: DbExecutor, meta: TrashMeta, payload: TrashPayload): number {
  const now = Date.now();
  return insertTrash(ex, {
    kind: meta.kind,
    title: meta.title,
    subtitle: meta.subtitle ?? null,
    amountMinor: meta.amountMinor ?? null,
    payload: JSON.stringify(payload),
    hidden: meta.hidden ?? false,
    createdAt: now,
    expiresAt: now + TRASH_TTL_MS,
  });
}

/** Rows of the given transactions and their entries, for a payload. */
export function snapshotTransactions(ex: DbExecutor, ids: number[]): TrashPayload["rows"] {
  if (ids.length === 0) return { transactions: [], transactionEntries: [] };
  const idList = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  return {
    transactions: selectRows(ex, "transactions", sql`id IN (${idList})`),
    transactionEntries: selectRows(ex, "transactionEntries", sql`transaction_id IN (${idList})`),
  };
}

export function snapshotRows(ex: DbExecutor, key: DataTableKey, ids: number[]): StoredRow[] {
  if (ids.length === 0) return [];
  return selectRows(ex, key, sql`id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
}

const exists = (ex: DbExecutor, table: string, id: unknown) =>
  id !== null && id !== undefined && ex.get(sql`SELECT 1 FROM ${sql.identifier(table)} WHERE id = ${id as number}`) !== undefined;

/**
 * Optional links behave like ON DELETE SET NULL: if what they pointed at is gone,
 * restore without the link instead of failing.
 */
function clearMissingOptionalLinks(ex: DbExecutor, rows: TrashPayload["rows"]) {
  const optional: Partial<Record<DataTableKey, [string, string][]>> = {
    transactions: [["recurrence_id", "recurrences"]],
    debts: [
      ["account_id", "accounts"],
      ["secured_account_id", "accounts"],
    ],
    savingsGoals: [["account_id", "accounts"]],
  };
  for (const [key, links] of Object.entries(optional) as [DataTableKey, [string, string][]][]) {
    for (const row of rows[key] ?? []) {
      for (const [column, table] of links) {
        if (row[column] !== null && row[column] !== undefined && !exists(ex, table, row[column])) row[column] = null;
      }
    }
  }
}

function applyUpdate(ex: DbExecutor, update: TrashUpdate) {
  if (update.ids.length === 0) return;
  const assignments = sql.join(
    Object.entries(update.set).map(([column, value]) => sql`${sql.identifier(column)} = ${value}`),
    sql`, `,
  );
  const idList = sql.join(update.ids.map((id) => sql`${id}`), sql`, `);
  ex.run(sql`UPDATE ${sql.identifier(update.table)} SET ${assignments} WHERE id IN (${idList})`);
}

/**
 * Undo: puts the saved rows back with their original IDs and re-applies fix-ups,
 * in one transaction. Refuses (changing nothing) if something it needs is gone or
 * the ledger rules would break.
 */
export async function restoreFromTrash(id: number): Promise<void> {
  return runWrite((tx) => {
    const item = findTrash(tx, id);
    if (!item || item.expiresAt <= Date.now()) throw notFoundError("deleted item");
    const payload = JSON.parse(item.payload) as TrashPayload;
    clearMissingOptionalLinks(tx, payload.rows);
    try {
      for (const key of INSERT_ORDER) {
        const rows = payload.rows[key];
        if (rows?.length) insertRows(tx, key, rows);
      }
    } catch (error) {
      const message = error instanceof Error ? `${error.message} ${String((error as { cause?: unknown }).cause ?? "")}` : "";
      if (/UNIQUE/i.test(message)) {
        throw invalidStateError(
          "Can't restore: something it would bring back exists again (an item with the same name, or a budget for the same category and month). Rename or remove that first.",
        );
      }
      if (/FOREIGN KEY/i.test(message)) {
        throw invalidStateError("Can't restore: the account or category it belongs to was deleted.");
      }
      throw error;
    }
    for (const update of payload.updates ?? []) applyUpdate(tx, update);
    // A restored card payment can change the interest split of the others.
    syncAllCreditPaymentEntries(tx);
    ensureDebtExtraCategories(tx);
    const violations = findIntegrityViolations(tx);
    if (violations.length > 0) {
      throw invalidStateError(`Can't restore: it no longer fits your current records (${violations[0].check}).`);
    }
    deleteTrashRow(tx, id);
  });
}

export interface TrashItem {
  id: number;
  kind: TrashKind;
  title: string;
  subtitle: string | null;
  amountMinor: number | null;
  createdAt: number;
  expiresAt: number;
}

const toItem = (row: TrashRow): TrashItem => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  subtitle: row.subtitle,
  amountMinor: row.amountMinor,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
});

export function getTrashList(now: number = Date.now()): TrashItem[] {
  return listTrash(db, now).map(toItem);
}

/** The item the Undo bar should offer: the newest one, if it was created moments ago. */
export function getLatestUndoable(now: number = Date.now()): TrashItem | null {
  const row = newestTrash(db);
  if (!row || now - row.createdAt > UNDO_WINDOW_MS) return null;
  return toItem(row);
}

export async function deleteTrashNow(id: number): Promise<void> {
  return runWrite((tx) => {
    if (!findTrash(tx, id)) throw notFoundError("deleted item");
    deleteTrashRow(tx, id);
  });
}

export async function emptyTrash(): Promise<void> {
  return runWrite((tx) => deleteAllTrash(tx));
}

/** Permanently removes items older than 2 days. Runs on app open and foreground. */
export async function purgeExpiredTrash(now: number = Date.now()): Promise<void> {
  return runWrite((tx) => deleteExpiredTrash(tx, now));
}

/** Used by reset-everything and backup restore: old bin items would refer to replaced data. */
export function clearTrash(ex: DbExecutor): void {
  deleteAllTrash(ex);
}

