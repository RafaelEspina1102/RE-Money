import { db } from "@/db/client";
import type { CategoryKind, TransactionType } from "@/db/schema";
import { addMonths } from "@/shared/lib/dates";
import { notFoundError } from "@/shared/lib/errors";
import { largestRemainderPercents } from "@/shared/lib/money";

import { findCategory } from "../../categories/repositories/categoryRepository";
import { categoryTotals, monthlyTotals, typeTotals } from "../repositories/analysisRepository";

export type AnalysisMode = "expense" | "income" | "cashflow" | "compare";

export interface BreakdownSlice {
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  amountMinor: number;
  percent: number;
}

export interface CategoryBreakdown {
  totalMinor: number;
  slices: BreakdownSlice[];
}

export function getCategoryBreakdown(period: string, kind: CategoryKind): CategoryBreakdown {
  const rows = categoryTotals(db, kind, period).map((row) => ({ ...row, total: Number(row.total) }));
  const percents = largestRemainderPercents(rows.map((row) => row.total));
  return {
    totalMinor: rows.reduce((sum, row) => sum + row.total, 0),
    slices: rows.map((row, index) => ({
      categoryId: row.rootId,
      name: row.rootName,
      icon: row.rootIcon,
      color: row.rootColor,
      amountMinor: row.total,
      percent: percents[index],
    })),
  };
}

export interface CashFlowLine {
  type: TransactionType;
  label: string;
  amountMinor: number;
  count: number;
}

export interface CashFlowSummary {
  inflowMinor: number;
  outflowMinor: number;
  netMinor: number;
  inflows: CashFlowLine[];
  outflows: CashFlowLine[];
  transfers: { amountMinor: number; count: number };
}

const INFLOW: TransactionType[] = ["income", "debt_borrow", "debt_collect", "savings_withdraw"];
const OUTFLOW: TransactionType[] = [
  "expense",
  "debt_lend",
  "debt_repay",
  "credit_payment",
  "savings_deposit",
];
const CASH_FLOW_LABELS: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expenses",
  transfer: "Transfers",
  debt_borrow: "Borrowed",
  debt_lend: "Lent",
  debt_repay: "Debt repaid",
  debt_collect: "Debt collected",
  credit_payment: "Credit paid",
  savings_deposit: "Saved",
  savings_withdraw: "Withdrawn from savings",
};

/** All cash movements for the month; transfers are internal (architecture §10.6.9). */
export function getCashFlow(period: string): CashFlowSummary {
  const totals = new Map(
    typeTotals(db, period).map((row) => [row.type, { total: Number(row.total), count: Number(row.count) }]),
  );
  const lines = (types: TransactionType[]) =>
    types
      .map((type) => ({
        type,
        label: CASH_FLOW_LABELS[type],
        amountMinor: totals.get(type)?.total ?? 0,
        count: totals.get(type)?.count ?? 0,
      }))
      .filter((line) => line.count > 0);
  const inflows = lines(INFLOW);
  const outflows = lines(OUTFLOW);
  const inflowMinor = inflows.reduce((sum, line) => sum + line.amountMinor, 0);
  const outflowMinor = outflows.reduce((sum, line) => sum + line.amountMinor, 0);
  return {
    inflowMinor,
    outflowMinor,
    netMinor: inflowMinor - outflowMinor,
    inflows,
    outflows,
    transfers: {
      amountMinor: totals.get("transfer")?.total ?? 0,
      count: totals.get("transfer")?.count ?? 0,
    },
  };
}

export interface TrendPoint {
  period: string;
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
}

/** MoneyWallet-style monthly overview ending at `endPeriod`. */
export function getMonthlyTrend(endPeriod: string, months = 6, rootCategoryId?: number): TrendPoint[] {
  const startPeriod = addMonths(endPeriod, -(months - 1));
  const rows = new Map(
    monthlyTotals(db, startPeriod, endPeriod, rootCategoryId).map((row) => [row.period, row]),
  );
  return Array.from({ length: months }, (_, index) => {
    const period = addMonths(startPeriod, index);
    const row = rows.get(period);
    const incomeMinor = Number(row?.income ?? 0);
    const expenseMinor = Number(row?.expense ?? 0);
    return { period, incomeMinor, expenseMinor, netMinor: incomeMinor - expenseMinor };
  });
}

export interface CategoryOverview {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  trend: TrendPoint[];
  totalMinor: number;
  averageMinor: number;
}

export function getCategoryOverview(categoryId: number, endPeriod: string, months = 6): CategoryOverview {
  const category = findCategory(db, categoryId);
  if (!category) throw notFoundError("category");
  const trend = getMonthlyTrend(endPeriod, months, categoryId);
  const totalMinor = trend.reduce(
    (sum, point) => sum + (category.kind === "income" ? point.incomeMinor : point.expenseMinor),
    0,
  );
  return {
    id: category.id,
    name: category.name,
    kind: category.kind,
    icon: category.icon,
    color: category.color,
    trend,
    totalMinor,
    averageMinor: Math.round(totalMinor / months),
  };
}

export interface ComparisonRow {
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  currentMinor: number;
  otherMinor: number;
  /** current − other. */
  diffMinor: number;
}

export interface MonthComparison {
  period: string;
  otherPeriod: string;
  income: { currentMinor: number; otherMinor: number };
  expense: { currentMinor: number; otherMinor: number };
  /** Top-level categories of `kind` used in either month, biggest change first. */
  rows: ComparisonRow[];
}

/**
 * Month-to-month comparison (owner request 2026-12-11): totals and each top-level
 * category of `period` against `otherPeriod`. Same rules as the other views
 * (extras/interest included, hidden categories and hidden records left out).
 */
export function getMonthComparison(period: string, otherPeriod: string, kind: CategoryKind): MonthComparison {
  const totals = (p: string) => {
    const row = monthlyTotals(db, p, p)[0];
    return { income: Number(row?.income ?? 0), expense: Number(row?.expense ?? 0) };
  };
  const current = totals(period);
  const other = totals(otherPeriod);
  const rows = new Map<number, ComparisonRow>();
  const add = (p: string, field: "currentMinor" | "otherMinor") => {
    for (const row of categoryTotals(db, kind, p)) {
      const entry = rows.get(row.rootId) ?? {
        categoryId: row.rootId,
        name: row.rootName,
        icon: row.rootIcon,
        color: row.rootColor,
        currentMinor: 0,
        otherMinor: 0,
        diffMinor: 0,
      };
      entry[field] = Number(row.total);
      rows.set(row.rootId, entry);
    }
  };
  add(period, "currentMinor");
  add(otherPeriod, "otherMinor");
  const list = [...rows.values()].map((row) => ({ ...row, diffMinor: row.currentMinor - row.otherMinor }));
  list.sort((a, b) => Math.abs(b.diffMinor) - Math.abs(a.diffMinor) || b.currentMinor - a.currentMinor);
  return {
    period,
    otherPeriod,
    income: { currentMinor: current.income, otherMinor: other.income },
    expense: { currentMinor: current.expense, otherMinor: other.expense },
    rows: list,
  };
}
