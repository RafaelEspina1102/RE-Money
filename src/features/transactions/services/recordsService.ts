import { and, desc, eq, inArray, type SQL } from "drizzle-orm";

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

import { readAllSettings } from "../../settings/repositories/settingsRepository";

import {
  accountBalancesAsOf,
  categoryOrExtraSql,
  type DebtExtra,
  filterConditionsSql,
  findEntries,
  type LedgerFilter,
  listDebtExtras,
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

function loadRecordRows(condition: SQL | undefined): RecordRow[] {
  const rows = db
    .select({
      t: transactions,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
      debtName: debts.name,
      creditName: credits.name,
      goalName: savingsGoals.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(debts, eq(debts.id, transactions.debtId))
    .leftJoin(credits, eq(credits.id, transactions.creditId))
    .leftJoin(savingsGoals, eq(savingsGoals.id, transactions.savingsGoalId))
    .where(condition)
    .orderBy(desc(transactions.occurredAt), desc(transactions.id))
    .all();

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
  const extras = rows.some((row) => row.t.debtId !== null) ? listDebtExtras(db) : new Map<number, DebtExtra>();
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

  return rows.flatMap<RecordRow>(({ t, categoryName, categoryIcon, categoryColor, debtName, creditName, goalName }) => {
    const txEntries = entriesByTx.get(t.id) ?? [];
    const signedMinor = txEntries.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const from = txEntries.find((entry) => entry.amountMinor < 0);
    const to = txEntries.find((entry) => entry.amountMinor > 0);
    const accountName = (id?: number) => (id !== undefined ? (accountNames.get(id) ?? "Account") : "");
    const creditId = sourceCredits.get(t.id);
    const creditLink = creditId !== undefined ? { owner: "credit" as const, id: creditId } : null;
    const base = {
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
      return {
        ...base,
        title: categoryName ?? "Category",
        subtitle: accountName((t.type === "income" ? to : from)?.accountId),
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
      subtitle: `${account || "No account"} · Extra on ${ownerName}`,
      icon: category?.icon ?? "hand-coins",
      color: category?.color ?? NEUTRAL_COLOR,
      amountMinor: extra.extraMinor,
      signedMinor: sign * extra.extraMinor,
      tone: extra.type,
      linked,
    };
    const restMinor = t.amountMinor - extra.extraMinor;
    if (restMinor <= 0) return extraRow;
    return [{ ...main, amountMinor: restMinor, signedMinor: sign * restMinor }, extraRow];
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

/** One month of records, newest first. Hidden records (archived accounts only) are left out. */
export function getRecords(period: string, filter: RecordFilter = NO_FILTER): RecordGroup[] {
  const rows = loadRecordRows(
    and(
      eq(transactions.period, period),
      visibleTransactionSql(transactions.id),
      ...filterConditionsSql(filter, transactions.id, categoryOrExtraSql(transactions.id, transactions.categoryId)),
    ),
    // With a category filter, a debt payment matches only through its extra.
  ).filter((row) => !filter.categoryIds?.length || (row.categoryId !== null && filter.categoryIds.includes(row.categoryId)));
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
