import { type AnyColumn, and, eq, inArray, type SQL, sql } from "drizzle-orm";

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

/** Settings holding the automatic category of debt extras (see `debtExtraService`). */
export const DEBT_EXTRA_CATEGORY_SETTING = {
  expense: "debt_extra_expense_category",
  income: "debt_extra_income_category",
} as const;

/**
 * Debt extras (owner decision 2026-12-03): money paid beyond what was borrowed is an
 * expense, money received beyond what was lent is income. Derived, never stored: a
 * debt's payments are taken oldest first, and whatever goes past the principal is the
 * extra of the payment that went past it. One row per payment that has an extra.
 */
export const debtExtrasSql: SQL = sql`
  SELECT id, type, extra_minor, local_date, period, category_id FROM (
    SELECT p.id AS id,
      CASE p.type WHEN 'debt_repay' THEN 'expense' ELSE 'income' END AS type,
      p.local_date AS local_date, p.period AS period,
      (SELECT CAST(s.value AS INTEGER) FROM app_settings s WHERE s.key =
        CASE p.type WHEN 'debt_repay' THEN ${sql.raw(`'${DEBT_EXTRA_CATEGORY_SETTING.expense}'`)}
        ELSE ${sql.raw(`'${DEBT_EXTRA_CATEGORY_SETTING.income}'`)} END) AS category_id,
      MIN(p.amount_minor, SUM(p.amount_minor) OVER (
        PARTITION BY p.debt_id ORDER BY p.occurred_at, p.id ROWS UNBOUNDED PRECEDING
      ) - d.principal_minor) AS extra_minor
    FROM transactions p JOIN debts d ON d.id = p.debt_id
    WHERE p.type IN ('debt_repay', 'debt_collect')
  ) WHERE extra_minor > 0`;

/**
 * Use as `FROM ${ledgerPartsSql} t` instead of `transactions t` in every income/expense,
 * budget or cash-flow report. Same rows, except a debt payment with an extra is split
 * into its debt part (left out when 0) and an `expense`/`income` part with a category.
 * The parts add up to the payment, and both keep its `id`.
 */
export const ledgerPartsSql: SQL = sql`(
  SELECT m.id AS id, m.type AS type, m.amount_minor - COALESCE(x.extra_minor, 0) AS amount_minor,
    m.local_date AS local_date, m.period AS period, m.category_id AS category_id
  FROM transactions m LEFT JOIN (${debtExtrasSql}) x ON x.id = m.id
  WHERE m.amount_minor > COALESCE(x.extra_minor, 0)
  UNION ALL
  SELECT x.id, x.type, x.extra_minor, x.local_date, x.period, x.category_id FROM (${debtExtrasSql}) x
)`;

/** SQL: the category of a transaction, or of its debt extra. */
export function categoryOrExtraSql(txId: SQL | AnyColumn, categoryId: SQL | AnyColumn): SQL {
  return sql`COALESCE(${categoryId}, (SELECT x.category_id FROM (${debtExtrasSql}) x WHERE x.id = ${txId}))`;
}

export interface DebtExtra {
  type: "income" | "expense";
  extraMinor: number;
  categoryId: number | null;
}

/** Payments that include an extra, by transaction ID. */
export function listDebtExtras(ex: DbExecutor): Map<number, DebtExtra> {
  const rows = ex.all<{ id: number; type: DebtExtra["type"]; extra: number; categoryId: number | null }>(
    sql`SELECT x.id AS id, x.type AS type, x.extra_minor AS extra, x.category_id AS categoryId FROM (${debtExtrasSql}) x`,
  );
  return new Map(
    rows.map((row) => [
      Number(row.id),
      { type: row.type, extraMinor: Number(row.extra), categoryId: row.categoryId === null ? null : Number(row.categoryId) },
    ]),
  );
}

/** Records in this category, including debt extras counted under it. */
export function countCategoryUsage(ex: DbExecutor, categoryId: number): number {
  const row = ex.get<{ count: number }>(
    sql`SELECT COUNT(*) AS count FROM ${ledgerPartsSql} t WHERE t.category_id = ${categoryId}`,
  );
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
 * balance is its available credit, which is not the user's money. `activeOnly`
 * leaves out archived accounts (owner decision 2026-11-21: they are not part of
 * Total balance). `accountIds` (when non-empty) keeps only those accounts.
 */
export function accountBalancesAsOf(
  ex: DbExecutor,
  asOfDate: string,
  filter: { kind?: "cash" | "credit"; activeOnly?: boolean; accountIds?: number[] } = {},
): Map<number, number> {
  const conditions = [sql`1 = 1`];
  if (filter.kind) conditions.push(sql`a.kind = ${filter.kind}`);
  if (filter.activeOnly) conditions.push(sql`a.archived_at IS NULL`);
  if (filter.accountIds?.length) conditions.push(sql`a.id IN (${idList(filter.accountIds)})`);
  const rows = ex.all<{ id: number; balance: number }>(sql`
    SELECT a.id AS id,
      (CASE WHEN a.opened_on <= ${asOfDate} THEN a.opening_balance_minor ELSE 0 END)
      + COALESCE((
          SELECT SUM(e.amount_minor)
          FROM transaction_entries e
          JOIN transactions t ON t.id = e.transaction_id
          WHERE e.account_id = a.id AND t.local_date <= ${asOfDate}
        ), 0) AS balance
    FROM accounts a WHERE ${sql.join(conditions, sql` AND `)}
  `);
  return new Map(rows.map((row) => [row.id, Number(row.balance)]));
}

function idList(ids: number[]): SQL {
  return sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
}

/**
 * SQL condition: the transaction whose id is `txId` is shown in Records and counted
 * in totals, analysis and budgets. Records that only move money on archived
 * accounts are hidden (owner decision 2026-11-21); one that also touches an active
 * account (e.g. a transfer to it) stays, so that account's balance still adds up.
 * Records with no entries (a debt recorded without an account) always show.
 * Hiding changes no data: debt, credit and savings progress still count them.
 */
export function visibleTransactionSql(txId: SQL | AnyColumn): SQL {
  return sql`(
    EXISTS (SELECT 1 FROM transaction_entries ve JOIN accounts va ON va.id = ve.account_id
      WHERE ve.transaction_id = ${txId} AND va.archived_at IS NULL)
    OR NOT EXISTS (SELECT 1 FROM transaction_entries ve WHERE ve.transaction_id = ${txId})
  )`;
}

/** Records/Accounts filter, already resolved to exact IDs. Empty lists mean "no filter". */
export interface LedgerFilter {
  /** Keep transactions with an entry on one of these accounts. */
  accountIds?: number[];
  /** Keep income/expense in exactly these categories (transfers and linked records drop out). */
  categoryIds?: number[];
}

/** SQL conditions for a filter, for the transaction whose id is `txId` and category is `categoryId`. */
export function filterConditionsSql(filter: LedgerFilter, txId: SQL | AnyColumn, categoryId: SQL | AnyColumn): SQL[] {
  const conditions: SQL[] = [];
  if (filter.accountIds?.length) {
    conditions.push(sql`EXISTS (SELECT 1 FROM transaction_entries fe
      WHERE fe.transaction_id = ${txId} AND fe.account_id IN (${idList(filter.accountIds)}))`);
  }
  if (filter.categoryIds?.length) conditions.push(sql`${categoryId} IN (${idList(filter.categoryIds)})`);
  return conditions;
}

/**
 * Sum of income/expense amounts (debt extras included), optionally limited to a period, up
 * to a date, and by a Records/Accounts filter. Hidden records (archived accounts only) are left out.
 */
export function sumByType(
  ex: DbExecutor,
  options: { period?: string; upToDate?: string; filter?: LedgerFilter },
): { income: number; expense: number } {
  const conditions = [sql`t.type IN ('income', 'expense')`, visibleTransactionSql(sql.raw("t.id"))];
  if (options.period) conditions.push(sql`t.period = ${options.period}`);
  if (options.upToDate) conditions.push(sql`t.local_date <= ${options.upToDate}`);
  if (options.filter) conditions.push(...filterConditionsSql(options.filter, sql.raw("t.id"), sql.raw("t.category_id")));
  const row = ex.get<{ income: number | null; expense: number | null }>(sql`
    SELECT
      SUM(CASE WHEN t.type = 'income' THEN t.amount_minor ELSE 0 END) AS income,
      SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor ELSE 0 END) AS expense
    FROM ${ledgerPartsSql} t
    WHERE ${sql.join(conditions, sql` AND `)}
  `);
  return { income: Number(row?.income ?? 0), expense: Number(row?.expense ?? 0) };
}
