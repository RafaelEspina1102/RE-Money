import { and, eq, inArray, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { transactionEntries, transactions, type TransactionType } from "@/db/schema";

/**
 * The only module that writes `transactions` + `transaction_entries`.
 * Every function is synchronous so it can run inside `runWrite`.
 */

export interface LedgerHeader {
  type: TransactionType;
  amountMinor: number;
  occurredAt: number;
  localDate: string;
  period: string;
  categoryId?: number | null;
  debtId?: number | null;
  creditId?: number | null;
  savingsGoalId?: number | null;
  note?: string | null;
  idempotencyKey?: string | null;
  /** Set only by the recurrence generator. */
  recurrenceId?: number | null;
  /** Foreign-currency occurrence (display only; amounts above are in the home currency). */
  originalCurrency?: string | null;
  originalAmountMinor?: number | null;
  exchangeRateScaled?: number | null;
  rateDate?: string | null;
}

export interface LedgerEntry {
  accountId: number;
  /** Signed: positive increases the account, negative decreases it. */
  amountMinor: number;
}

export type TransactionRow = typeof transactions.$inferSelect;
export type EntryRow = typeof transactionEntries.$inferSelect;

export function insertLedgerTransaction(
  ex: DbExecutor,
  header: LedgerHeader,
  entries: LedgerEntry[],
): number {
  const now = Date.now();
  const row = ex
    .insert(transactions)
    .values({
      type: header.type,
      amountMinor: header.amountMinor,
      occurredAt: header.occurredAt,
      localDate: header.localDate,
      period: header.period,
      categoryId: header.categoryId ?? null,
      debtId: header.debtId ?? null,
      creditId: header.creditId ?? null,
      savingsGoalId: header.savingsGoalId ?? null,
      note: header.note ?? null,
      idempotencyKey: header.idempotencyKey ?? null,
      recurrenceId: header.recurrenceId ?? null,
      originalCurrency: header.originalCurrency ?? null,
      originalAmountMinor: header.originalAmountMinor ?? null,
      exchangeRateScaled: header.exchangeRateScaled ?? null,
      rateDate: header.rateDate ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: transactions.id })
    .get();
  insertEntries(ex, row.id, entries, now);
  return row.id;
}

function insertEntries(ex: DbExecutor, transactionId: number, entries: LedgerEntry[], now: number) {
  if (entries.length === 0) return;
  ex.insert(transactionEntries)
    .values(
      entries.map((entry) => ({
        transactionId,
        accountId: entry.accountId,
        amountMinor: entry.amountMinor,
        createdAt: now,
      })),
    )
    .run();
}

/** Updates header fields (type is immutable) and replaces the entry set. */
export function replaceLedgerTransaction(
  ex: DbExecutor,
  id: number,
  header: Omit<
    LedgerHeader,
    "type" | "idempotencyKey" | "recurrenceId" | "originalCurrency" | "originalAmountMinor" | "exchangeRateScaled" | "rateDate"
  >,
  entries: LedgerEntry[],
): void {
  const now = Date.now();
  ex.update(transactions)
    .set({
      amountMinor: header.amountMinor,
      occurredAt: header.occurredAt,
      localDate: header.localDate,
      period: header.period,
      categoryId: header.categoryId ?? null,
      debtId: header.debtId ?? null,
      creditId: header.creditId ?? null,
      savingsGoalId: header.savingsGoalId ?? null,
      note: header.note ?? null,
      updatedAt: now,
    })
    .where(eq(transactions.id, id))
    .run();
  ex.delete(transactionEntries).where(eq(transactionEntries.transactionId, id)).run();
  insertEntries(ex, id, entries, now);
}

export function deleteLedgerTransaction(ex: DbExecutor, id: number): void {
  ex.delete(transactions).where(eq(transactions.id, id)).run();
}

export function deleteLedgerTransactionsWhere(
  ex: DbExecutor,
  link: { debtId?: number; creditId?: number; savingsGoalId?: number },
): void {
  if (link.debtId !== undefined) {
    ex.delete(transactions).where(eq(transactions.debtId, link.debtId)).run();
  }
  if (link.creditId !== undefined) {
    ex.delete(transactions).where(eq(transactions.creditId, link.creditId)).run();
  }
  if (link.savingsGoalId !== undefined) {
    ex.delete(transactions).where(eq(transactions.savingsGoalId, link.savingsGoalId)).run();
  }
}

export function findTransaction(ex: DbExecutor, id: number): TransactionRow | undefined {
  return ex.select().from(transactions).where(eq(transactions.id, id)).get();
}

export function findEntries(ex: DbExecutor, transactionIds: number[]): EntryRow[] {
  if (transactionIds.length === 0) return [];
  return ex
    .select()
    .from(transactionEntries)
    .where(inArray(transactionEntries.transactionId, transactionIds))
    .all();
}

export function findLinkedTransactions(
  ex: DbExecutor,
  link: { debtId?: number; creditId?: number; savingsGoalId?: number },
): TransactionRow[] {
  const condition =
    link.debtId !== undefined
      ? eq(transactions.debtId, link.debtId)
      : link.creditId !== undefined
        ? eq(transactions.creditId, link.creditId)
        : eq(transactions.savingsGoalId, link.savingsGoalId ?? -1);
  return ex
    .select()
    .from(transactions)
    .where(condition)
    .orderBy(sql`${transactions.occurredAt} DESC`, sql`${transactions.id} DESC`)
    .all();
}

/** Sum of `amount_minor` for linked transactions of the given types. */
export function sumLinked(
  ex: DbExecutor,
  link: { debtId?: number; creditId?: number; savingsGoalId?: number },
  types: TransactionType[],
): number {
  const linkCondition =
    link.debtId !== undefined
      ? eq(transactions.debtId, link.debtId)
      : link.creditId !== undefined
        ? eq(transactions.creditId, link.creditId)
        : eq(transactions.savingsGoalId, link.savingsGoalId ?? -1);
  const row = ex
    .select({ total: sql<number>`COALESCE(SUM(${transactions.amountMinor}), 0)` })
    .from(transactions)
    .where(and(linkCondition, inArray(transactions.type, types)))
    .get();
  return Number(row?.total ?? 0);
}

/** Totals per linked entity, used by list screens to avoid N+1 queries. */
export function sumLinkedByEntity(
  ex: DbExecutor,
  column: "debt_id" | "credit_id" | "savings_goal_id",
): { entityId: number; type: TransactionType; total: number }[] {
  return ex.all<{ entityId: number; type: TransactionType; total: number }>(sql`
    SELECT ${sql.raw(column)} AS entityId, type, SUM(amount_minor) AS total
    FROM transactions
    WHERE ${sql.raw(column)} IS NOT NULL
    GROUP BY ${sql.raw(column)}, type
  `);
}

export function countCategoryUsage(ex: DbExecutor, categoryId: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(transactions)
    .where(eq(transactions.categoryId, categoryId))
    .get();
  return Number(row?.count ?? 0);
}

export function countAccountEntries(ex: DbExecutor, accountId: number): number {
  const row = ex
    .select({ count: sql<number>`COUNT(*)` })
    .from(transactionEntries)
    .where(eq(transactionEntries.accountId, accountId))
    .get();
  return Number(row?.count ?? 0);
}

/**
 * Balance of every account as of a local date (inclusive). See architecture §10.3.
 * `kind` limits it to regular (`cash`) or `credit` accounts; a credit account's
 * balance is its available credit, which is not the user's money.
 */
export function accountBalancesAsOf(ex: DbExecutor, asOfDate: string, kind?: "cash" | "credit"): Map<number, number> {
  const kindFilter = kind ? sql`WHERE a.kind = ${kind}` : sql``;
  const rows = ex.all<{ id: number; balance: number }>(sql`
    SELECT a.id AS id,
      (CASE WHEN a.opened_on <= ${asOfDate} THEN a.opening_balance_minor ELSE 0 END)
      + COALESCE((
          SELECT SUM(e.amount_minor)
          FROM transaction_entries e
          JOIN transactions t ON t.id = e.transaction_id
          WHERE e.account_id = a.id AND t.local_date <= ${asOfDate}
        ), 0) AS balance
    FROM accounts a ${kindFilter}
  `);
  return new Map(rows.map((row) => [row.id, Number(row.balance)]));
}

/** Sum of ordinary income/expense amounts, optionally limited to a period and/or up to a date. */
export function sumByType(
  ex: DbExecutor,
  options: { period?: string; upToDate?: string },
): { income: number; expense: number } {
  const periodFilter = options.period ? sql`AND period = ${options.period}` : sql``;
  const dateFilter = options.upToDate ? sql`AND local_date <= ${options.upToDate}` : sql``;
  const row = ex.get<{ income: number | null; expense: number | null }>(sql`
    SELECT
      SUM(CASE WHEN type = 'income' THEN amount_minor ELSE 0 END) AS income,
      SUM(CASE WHEN type = 'expense' THEN amount_minor ELSE 0 END) AS expense
    FROM transactions
    WHERE type IN ('income', 'expense') ${periodFilter} ${dateFilter}
  `);
  return { income: Number(row?.income ?? 0), expense: Number(row?.expense ?? 0) };
}
