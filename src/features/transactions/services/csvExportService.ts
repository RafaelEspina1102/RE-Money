import { db } from "@/db/client";
import type { TransactionType } from "@/db/schema";
import { csvText, toCsv } from "@/shared/lib/csv";
import { findForeignCurrency } from "@/shared/lib/currency";
import { validationError } from "@/shared/lib/errors";
import { minorToDecimal } from "@/shared/lib/money";
import { writeAndShare } from "@/shared/lib/shareFile";
import { optionalLocalDate } from "@/shared/lib/validation";

import { getSettings } from "../../settings/services/settingsService";
import {
  categoryNames,
  type ExportEntryRow,
  listEntriesForExport,
  listTransactionsForExport,
} from "../repositories/exportRepository";
import { listExtras } from "../repositories/ledgerRepository";
import { TYPE_LABELS } from "./recordsService";

/** Money coming in (+) and going out (−), as in Cash flow; transfers are 0. */
const SIGN: Record<TransactionType, 1 | -1 | 0> = {
  income: 1,
  debt_borrow: 1,
  debt_collect: 1,
  savings_withdraw: 1,
  expense: -1,
  debt_lend: -1,
  debt_repay: -1,
  credit_payment: -1,
  savings_deposit: -1,
  transfer: 0,
};

/** Types where the money arrives in the account (the "Account" column is where it went). */
const INTO_ACCOUNT = new Set<TransactionType>(["income", "debt_borrow", "debt_collect", "savings_withdraw"]);

const HEADER = [
  "Date",
  "Time",
  "Type",
  "Category",
  "Parent category",
  "Account",
  "To account",
  "Amount",
  "Signed amount",
  "Currency",
  "Note",
  "Linked to",
  "Original amount",
  "Original currency",
  "Exchange rate",
];

/** All-time bounds for "All time". */
export const ALL_TIME = { from: "0000-01-01", to: "9999-12-31" } as const;

const pad = (value: number) => String(value).padStart(2, "0");
const timeOf = (epochMs: number) => {
  const date = new Date(epochMs);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A rate stored × 10⁸ as a plain decimal ("58.12345678", trailing zeros dropped). */
function rateText(scaled: number | null): string {
  if (scaled === null) return "";
  const value = BigInt(scaled);
  const whole = value / 100_000_000n;
  const fraction = (value % 100_000_000n).toString().padStart(8, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Builds the CSV text for records dated in [from, to] (one row per record; an interest/extra part gets its own row, as in Records). */
export function buildRecordsCsv(from: string, to: string): { csv: string; rows: number } {
  const { currency } = getSettings();
  const money = (minor: number) => minorToDecimal(minor, currency.exponent);
  const transactions = listTransactionsForExport(db, from, to);
  const entries = new Map<number, ExportEntryRow[]>();
  for (const entry of listEntriesForExport(db, from, to)) {
    const list = entries.get(entry.transactionId) ?? [];
    list.push(entry);
    entries.set(entry.transactionId, list);
  }
  const extras = listExtras(db);
  const extraCategories = categoryNames(db, [
    ...new Set([...extras.values()].flatMap((extra) => (extra.categoryId === null ? [] : [extra.categoryId]))),
  ]);

  const rows: string[][] = [];
  for (const t of transactions) {
    const list = entries.get(t.id) ?? [];
    const out = list.find((entry) => entry.amountMinor < 0);
    const into = list.find((entry) => entry.amountMinor > 0);
    // Account: where money came from (or, for money coming in, where it went). To account: transfers and card payments.
    const account = INTO_ACCOUNT.has(t.type) ? into : (out ?? into);
    const toAccount = t.type === "transfer" || t.type === "credit_payment" ? into : undefined;
    const linked = t.debtName
      ? `Debt: ${t.debtName}`
      : t.creditName
        ? `Credit: ${t.creditName}`
        : t.goalName
          ? `Savings: ${t.goalName}`
          : "";
    const common = {
      date: t.localDate,
      time: timeOf(Number(t.occurredAt)),
      account: csvText(account?.accountName),
      note: csvText(t.note),
      linked: csvText(linked),
      original:
        t.originalAmountMinor !== null
          ? minorToDecimal(Number(t.originalAmountMinor), findForeignCurrency(t.originalCurrency)?.exponent ?? 2)
          : "",
      originalCurrency: t.originalCurrency ?? "",
      rate: rateText(t.exchangeRateScaled === null ? null : Number(t.exchangeRateScaled)),
    };
    const row = (
      type: string,
      category: string,
      parent: string,
      to: string,
      amountMinor: number,
      sign: number,
      accountText: string = common.account,
    ) => [
      common.date,
      common.time,
      type,
      csvText(category),
      csvText(parent),
      accountText,
      csvText(to),
      money(amountMinor),
      money(sign * amountMinor),
      currency.code,
      common.note,
      common.linked,
      common.original,
      common.originalCurrency,
      common.rate,
    ];
    // Shared income/expense (several accounts): one row per account with its part, so columns still add up.
    if ((t.type === "income" || t.type === "expense") && list.length > 1) {
      for (const entry of list) {
        rows.push(
          row(
            TYPE_LABELS[t.type],
            t.categoryName ?? "",
            t.parentCategoryName ?? "",
            "",
            Math.abs(Number(entry.amountMinor)),
            SIGN[t.type],
            csvText(entry.accountName),
          ),
        );
      }
      continue;
    }
    const extra = extras.get(Number(t.id));
    const mainMinor = Number(t.amountMinor) - (extra?.extraMinor ?? 0);
    if (mainMinor > 0) {
      rows.push(
        row(
          TYPE_LABELS[t.type],
          t.categoryName ?? "",
          t.parentCategoryName ?? "",
          toAccount?.accountName ?? "",
          mainMinor,
          SIGN[t.type],
        ),
      );
    }
    if (extra) {
      const name = extra.categoryId !== null ? (extraCategories.get(extra.categoryId) ?? "") : "";
      rows.push(row(TYPE_LABELS[extra.type], name, "", "", extra.extraMinor, extra.type === "income" ? 1 : -1));
    }
  }
  return { csv: toCsv(HEADER, rows), rows: rows.length };
}

export interface CsvRange {
  from: string;
  to: string;
  /** Shown in the file name, e.g. "2026-12" or "all". */
  label: string;
}

/** Exports records dated in the range as a CSV file through the share sheet. Reads only. */
export async function exportRecordsCsv(range: CsvRange): Promise<number> {
  const from = optionalLocalDate(range.from);
  const to = optionalLocalDate(range.to);
  if (!from || !to) throw validationError("Choose the dates to export.", "date");
  if (from > to) throw validationError("The start date is after the end date.", "date");
  const { csv, rows } = buildRecordsCsv(from, to);
  if (rows === 0) throw validationError("There are no records in these dates.", "date");
  const label = range.label.replace(/[^0-9A-Za-z_-]/g, "") || `${from}_${to}`;
  await writeAndShare(`re-money-records-${label}.csv`, csv, "text/csv", "Save RE-Money records");
  return rows;
}
