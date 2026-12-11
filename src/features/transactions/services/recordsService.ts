import { and, type AnyColumn, desc, eq, inArray, or, type SQL, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  accounts,
  categories,
  credits,
  debts,
  savingsGoals,
  transactions,
  type TransactionType,
} from "@/db/schema";
import { lastDayOfPeriod, todayLocalDate } from "@/shared/lib/dates";
import { convertMinor, findForeignCurrency, formatForeign, formatScaledRate } from "@/shared/lib/currency";
import { notFoundError } from "@/shared/lib/errors";
import { parseAmountToMinor } from "@/shared/lib/money";

import { readAllSettings } from "../../settings/repositories/settingsRepository";

import {
  accountBalancesAsOf,
  categoryOrExtraSql,
  type Extra,
  filterConditionsSql,
  findEntries,
  type LedgerFilter,
  listExtras,
  sumByType,
  visibleTransactionSql,
} from "../repositories/ledgerRepository";
import { isOrdinaryType } from "./transactionService";

export type RecordTone = "income" | "expense" | "neutral";
export type LinkedOwner = "debt" | "credit" | "savings";

/** `extra`: the part of a debt payment beyond the debt's amount, shown as its own expense/income. */
export type RecordPart = "main" | "extra";

export interface RecordRow {
  /** Transaction ID. A debt payment with an extra gives two rows with the same ID. */
  id: number;
  part: RecordPart;
  categoryId: number | null;
  type: TransactionType;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  amountMinor: number;
  /** Net effect on the user's accounts: +, − or 0 (transfer). */
  signedMinor: number;
  tone: RecordTone;
  localDate: string;
  occurredAt: number;
  note: string | null;
  linked: { owner: LinkedOwner; id: number } | null;
  /**
   * An income/expense paid from (or into) several accounts: each account's part, positive,
   * the account that pays the rest first. Null for every other record.
   */
  parts: { accountId: number; amountMinor: number }[] | null;
  isFuture: boolean;
  /** Added automatically by a recurrence. */
  recurring: boolean;
  /** Foreign-currency occurrence details, e.g. "USD 15.99 @ 63.72". */
  foreign: {
    label: string;
    rateLabel: string;
    rateDate: string;
    approximate: boolean;
    /** The peso amount was edited after conversion (e.g. to the statement amount). */
    edited: boolean;
  } | null;
}

export interface RecordGroup {
  localDate: string;
  rows: RecordRow[];
  netMinor: number;
}

export const TYPE_LABELS: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
  debt_borrow: "Borrowed",
  debt_lend: "Lent",
  debt_repay: "Debt repayment",
  debt_collect: "Debt collected",
  credit_payment: "Credit payment",
  savings_deposit: "Savings deposit",
  savings_withdraw: "Savings withdrawal",
};

const TYPE_ICONS: Partial<Record<TransactionType, string>> = {
  transfer: "arrow-left-right",
  debt_borrow: "handshake",
  debt_lend: "handshake",
  debt_repay: "handshake",
  debt_collect: "handshake",
  credit_payment: "credit-card",
  savings_deposit: "piggy-bank",
  savings_withdraw: "piggy-bank",
};

const NEUTRAL_COLOR = "#78909C";

function homeExponent(): number {
  const value = Number(readAllSettings(db).currency_exponent);
  return Number.isInteger(value) && value >= 0 && value <= 3 ? value : 2;
}

function foreignDetails(t: typeof transactions.$inferSelect): RecordRow["foreign"] {
  const currency = findForeignCurrency(t.originalCurrency);
  if (!currency || t.originalAmountMinor === null || t.exchangeRateScaled === null || t.rateDate === null) return null;
  const converted = convertMinor(t.originalAmountMinor, t.exchangeRateScaled, currency.exponent, homeExponent());
  return {
    label: formatForeign(t.originalAmountMinor, currency),
    rateLabel: formatScaledRate(t.exchangeRateScaled),
    rateDate: t.rateDate,
    approximate: t.rateDate !== t.localDate,
    edited: converted !== t.amountMinor,
  };
}

function loadRecordRows(condition: SQL | undefined, limit?: number): RecordRow[] {
  const query = db
    .select({
      t: transactions,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
      debtName: debts.name,
      creditName: credits.name,
      goalName: savingsGoals.name,
      /** Set when the debt/credit has an installment plan with a total to pay. */
      planTotal: sql<number | null>`COALESCE(${debts.totalMinor}, ${credits.totalMinor})`,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(debts, eq(debts.id, transactions.debtId))
    .leftJoin(credits, eq(credits.id, transactions.creditId))
    .leftJoin(savingsGoals, eq(savingsGoals.id, transactions.savingsGoalId))
    .where(condition)
    .orderBy(desc(transactions.occurredAt), desc(transactions.id));
  const rows = limit === undefined ? query.all() : query.limit(limit).all();

  const entries = findEntries(
    db,
    rows.map((row) => row.t.id),
  );
  // Expenses/transfers from a credit account belong to the credit they created.
  const txIds = rows.map((row) => row.t.id);
  const sourceCredits = new Map(
    txIds.length
      ? db
          .select({ id: credits.id, source: credits.sourceTransactionId })
          .from(credits)
          .where(inArray(credits.sourceTransactionId, txIds))
          .all()
          .map((row) => [row.source as number, row.id] as const)
      : [],
  );
  const accountIds = [...new Set(entries.map((entry) => entry.accountId))];
  const accountNames = new Map(
    accountIds.length
      ? db
          .select({ id: accounts.id, name: accounts.name })
          .from(accounts)
          .where(inArray(accounts.id, accountIds))
          .all()
          .map((row) => [row.id, row.name] as const)
      : [],
  );
  const entriesByTx = new Map<number, typeof entries>();
  for (const entry of entries) {
    const list = entriesByTx.get(entry.transactionId) ?? [];
    list.push(entry);
    entriesByTx.set(entry.transactionId, list);
  }
  const today = todayLocalDate();
  const extras = rows.some((row) => row.t.debtId !== null || row.t.creditId !== null)
    ? listExtras(db)
    : new Map<number, Extra>();
  const extraCategoryIds = [...new Set([...extras.values()].flatMap((extra) => extra.categoryId ?? []))];
  const extraCategories = new Map(
    extraCategoryIds.length
      ? db
          .select()
          .from(categories)
          .where(inArray(categories.id, extraCategoryIds))
          .all()
          .map((row) => [row.id, row] as const)
      : [],
  );

  return rows.flatMap<RecordRow>(({ t, categoryName, categoryIcon, categoryColor, debtName, creditName, goalName, planTotal }) => {
    const txEntries = entriesByTx.get(t.id) ?? [];
    const signedMinor = txEntries.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const from = txEntries.find((entry) => entry.amountMinor < 0);
    const to = txEntries.find((entry) => entry.amountMinor > 0);
    const accountName = (id?: number) => (id !== undefined ? (accountNames.get(id) ?? "Account") : "");
    const creditId = sourceCredits.get(t.id);
    const creditLink = creditId !== undefined ? { owner: "credit" as const, id: creditId } : null;
    const base = {
      parts: null,
      id: t.id,
      part: "main" as const,
      categoryId: t.categoryId,
      type: t.type,
      amountMinor: t.amountMinor,
      signedMinor,
      localDate: t.localDate,
      occurredAt: t.occurredAt,
      note: t.note,
      isFuture: t.localDate > today,
      recurring: t.recurrenceId !== null,
      foreign: foreignDetails(t),
    };

    if (t.type === "income" || t.type === "expense") {
      const shared = txEntries.length > 1;
      return {
        ...base,
        title: categoryName ?? "Category",
        subtitle: shared
          ? txEntries.map((entry) => accountName(entry.accountId)).join(" + ")
          : accountName((t.type === "income" ? to : from)?.accountId),
        parts: shared
          ? txEntries.map((entry) => ({ accountId: entry.accountId, amountMinor: Math.abs(entry.amountMinor) }))
          : null,
        icon: categoryIcon ?? "tag",
        color: categoryColor ?? NEUTRAL_COLOR,
        tone: t.type,
        linked: creditLink,
      };
    }
    if (t.type === "transfer") {
      return {
        ...base,
        title: "Transfer",
        subtitle: `${accountName(from?.accountId)} → ${accountName(to?.accountId)}`,
        icon: TYPE_ICONS.transfer ?? "arrow-left-right",
        color: NEUTRAL_COLOR,
        tone: "neutral" as const,
        linked: creditLink,
      };
    }
    const owner: LinkedOwner = t.debtId !== null ? "debt" : t.creditId !== null ? "credit" : "savings";
    const ownerName = debtName ?? creditName ?? goalName ?? "";
    const account = accountName((from ?? to)?.accountId);
    const linked = { owner, id: (t.debtId ?? t.creditId ?? t.savingsGoalId) as number };
    const main: RecordRow = {
      ...base,
      title: `${TYPE_LABELS[t.type]} · ${ownerName}`,
      subtitle: account || "No account",
      icon: TYPE_ICONS[t.type] ?? "circle",
      color: NEUTRAL_COLOR,
      tone: "neutral" as const,
      linked,
    };
    const extra = extras.get(t.id);
    if (!extra) return main;
    const category = extra.categoryId !== null ? extraCategories.get(extra.categoryId) : undefined;
    const sign = extra.type === "income" ? 1 : -1;
    const extraRow: RecordRow = {
      ...base,
      part: "extra",
      type: extra.type,
      categoryId: extra.categoryId,
      title: category?.name ?? TYPE_LABELS[extra.type],
      subtitle: `${account || "No account"} · ${planTotal !== null ? "Interest on" : "Extra on"} ${ownerName}`,
      icon: category?.icon ?? "hand-coins",
      color: category?.color ?? NEUTRAL_COLOR,
      amountMinor: extra.extraMinor,
      signedMinor: sign * extra.extraMinor,
      tone: extra.type,
      linked,
    };
    const restMinor = t.amountMinor - extra.extraMinor;
    if (restMinor <= 0) return extraRow;
    // A card payment gives the rest back to the card, so its own effect is what's left after the interest.
    return [{ ...main, amountMinor: restMinor, signedMinor: signedMinor - extraRow.signedMinor }, extraRow];
  });
}

/**
 * Records tab filter: any mix of accounts and categories (each list empty = all).
 * Category IDs are exact; the filter sheet ticks a parent's subcategories with it.
 */
export type RecordFilter = LedgerFilter;

export const NO_FILTER: RecordFilter = { accountIds: [], categoryIds: [] };

export function isFiltered(filter?: RecordFilter): boolean {
  return !!filter && ((filter.accountIds?.length ?? 0) > 0 || (filter.categoryIds?.length ?? 0) > 0);
}

/** SQL for the Records filter, plus the visibility rule (hidden = archived accounts only). */
function visibleAndFiltered(filter: RecordFilter): SQL[] {
  return [
    visibleTransactionSql(transactions.id),
    ...filterConditionsSql(filter, transactions.id, categoryOrExtraSql(transactions.id, transactions.categoryId)),
  ];
}

/** With a category filter, a debt payment matches only through its extra. */
const matchesCategoryFilter = (filter: RecordFilter) => (row: RecordRow) =>
  !filter.categoryIds?.length || (row.categoryId !== null && filter.categoryIds.includes(row.categoryId));

/** One month of records, newest first. Hidden records (archived accounts only) are left out. */
export function getRecords(period: string, filter: RecordFilter = NO_FILTER): RecordGroup[] {
  const rows = loadRecordRows(and(eq(transactions.period, period), ...visibleAndFiltered(filter))).filter(
    matchesCategoryFilter(filter),
  );
  return groupRecordsByDate(rows);
}

/** Rows (newest first) grouped by day, each with its income − expense. */
export function groupRecordsByDate(rows: RecordRow[]): RecordGroup[] {
  const groups: RecordGroup[] = [];
  for (const row of rows) {
    let group = groups[groups.length - 1];
    if (!group || group.localDate !== row.localDate) {
      group = { localDate: row.localDate, rows: [], netMinor: 0 };
      groups.push(group);
    }
    group.rows.push(row);
    if (row.type === "income") group.netMinor += row.amountMinor;
    if (row.type === "expense") group.netMinor -= row.amountMinor;
  }
  return groups;
}

/** Search shows at most this many records (newest first). */
export const SEARCH_LIMIT = 300;

export interface RecordSearch {
  groups: RecordGroup[];
  /** Rows shown (a payment with an extra counts twice, as in the list). */
  count: number;
  incomeMinor: number;
  expenseMinor: number;
  /** More records match than `SEARCH_LIMIT`. */
  truncated: boolean;
}

/** `LIKE` pattern for "contains", with `%`, `_` and `\` taken literally (`ESCAPE '\'`). */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Records search (owner request 2026-12-11), all months, newest first, like MoneyWallet's
 * SearchActivity. Matches the note, category or its parent, any account, the debt / credit /
 * savings goal, the date (`2026-12-25`), the type ("transfer"), or the exact amount when the
 * text reads as one. The Records filter still applies; hidden records stay hidden.
 */
export function searchRecords(query: string, filter: RecordFilter = NO_FILTER): RecordSearch {
  const text = query.trim();
  if (!text) return { groups: [], count: 0, incomeMinor: 0, expenseMinor: 0, truncated: false };
  const pattern = containsPattern(text);
  const like = (column: SQL | AnyColumn) => sql`${column} LIKE ${pattern} ESCAPE '\\'`;
  const lower = text.toLowerCase();
  const types = (Object.keys(TYPE_LABELS) as TransactionType[]).filter((type) => TYPE_LABELS[type].toLowerCase().includes(lower));
  const amountMinor = parseAmountToMinor(text.replace(/,/g, ""), homeExponent());
  const matches: SQL[] = [
    like(transactions.note),
    like(transactions.localDate),
    like(categories.name),
    sql`EXISTS (SELECT 1 FROM categories pc WHERE pc.id = ${categories.parentId} AND ${like(sql`pc.name`)})`,
    sql`EXISTS (SELECT 1 FROM transaction_entries se JOIN accounts sa ON sa.id = se.account_id
      WHERE se.transaction_id = ${transactions.id} AND ${like(sql`sa.name`)})`,
    like(debts.name),
    like(credits.name),
    like(savingsGoals.name),
  ];
  if (types.length > 0) matches.push(inArray(transactions.type, types));
  if (amountMinor !== null && amountMinor > 0) matches.push(eq(transactions.amountMinor, amountMinor));

  // One extra row tells whether there are more than the limit.
  const loaded = loadRecordRows(and(or(...matches), ...visibleAndFiltered(filter)), SEARCH_LIMIT + 1);
  const truncated = new Set(loaded.map((row) => row.id)).size > SEARCH_LIMIT;
  const lastId = truncated ? [...new Set(loaded.map((row) => row.id))][SEARCH_LIMIT - 1] : null;
  const kept = lastId === null ? loaded : loaded.slice(0, loaded.findLastIndex((row) => row.id === lastId) + 1);
  const rows = kept.filter(matchesCategoryFilter(filter));
  // Same as the Records header: with an account filter, a shared record counts only the chosen accounts' part.
  const chosen = filter.accountIds ?? [];
  const counted = (row: RecordRow) =>
    row.parts && chosen.length
      ? row.parts.filter((part) => chosen.includes(part.accountId)).reduce((sum, part) => sum + part.amountMinor, 0)
      : row.amountMinor;
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const row of rows) {
    if (row.tone === "income") incomeMinor += counted(row);
    if (row.tone === "expense") expenseMinor += counted(row);
  }
  return { groups: groupRecordsByDate(rows), count: rows.length, incomeMinor, expenseMinor, truncated };
}

export interface PeriodSummary {
  incomeMinor: number;
  expenseMinor: number;
  /**
   * Sum of active regular account balances at the end of the month (architecture §10.6.3);
   * credit and archived accounts excluded. With an account filter, only those accounts.
   */
  totalBalanceMinor: number;
}

/** Sum of active regular accounts' balances on a date, optionally only `accountIds`. */
function totalBalance(asOfDate: string, accountIds?: number[]): number {
  let total = 0;
  for (const balance of accountBalancesAsOf(db, asOfDate, { kind: "cash", activeOnly: true, accountIds }).values()) {
    total += balance;
  }
  return total;
}

/**
 * Records/Analysis header. With a filter, Expense and Income are the matching records'
 * totals and Total balance is the filtered accounts' balance (all accounts if none chosen).
 */
export function getPeriodSummary(period: string, filter: RecordFilter = NO_FILTER): PeriodSummary {
  const totals = sumByType(db, { period, filter });
  return {
    incomeMinor: totals.income,
    expenseMinor: totals.expense,
    totalBalanceMinor: totalBalance(lastDayOfPeriod(period), filter.accountIds),
  };
}

export interface AllTimeSummary {
  totalBalanceMinor: number;
  incomeMinor: number;
  expenseMinor: number;
}

/**
 * Accounts/Categories header: all-time ordinary totals up to today. `accountIds`
 * (Accounts tab filter) limits the balance, income and expense to those accounts.
 */
export function getAllTimeSummary(accountIds: number[] = []): AllTimeSummary {
  const today = todayLocalDate();
  const totals = sumByType(db, { upToDate: today, filter: { accountIds } });
  return { totalBalanceMinor: totalBalance(today, accountIds), incomeMinor: totals.income, expenseMinor: totals.expense };
}

export interface RecordDetail extends RecordRow {
  categoryParentName: string | null;
  editable: boolean;
  entries: { accountName: string; amountMinor: number }[];
}

/** `part` picks the extra of a debt payment; falls back to whichever part still exists. */
export function getRecordDetail(id: number, part: RecordPart = "main"): RecordDetail {
  const rows = loadRecordRows(eq(transactions.id, id));
  const row = rows.find((candidate) => candidate.part === part) ?? rows[0];
  if (!row) throw notFoundError("record");
  let categoryParentName: string | null = null;
  if (row.categoryId !== null) {
    const category = db.select().from(categories).where(eq(categories.id, row.categoryId)).get();
    if (category?.parentId) {
      categoryParentName =
        db
          .select({ name: categories.name })
          .from(categories)
          .where(and(eq(categories.id, category.parentId)))
          .get()?.name ?? null;
    }
  }
  const entries = findEntries(db, [id]).map((entry) => ({
    accountName:
      db.select({ name: accounts.name }).from(accounts).where(eq(accounts.id, entry.accountId)).get()
        ?.name ?? "Account",
    amountMinor: entry.amountMinor,
  }));
  return { ...row, categoryParentName, editable: isOrdinaryType(row.type) && row.linked === null, entries };
}
