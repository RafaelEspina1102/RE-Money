import { sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import type { AccountKind, TransactionType } from "@/db/schema";

export interface ExportTransactionRow {
  id: number;
  type: TransactionType;
  amountMinor: number;
  localDate: string;
  occurredAt: number;
  note: string | null;
  originalCurrency: string | null;
  originalAmountMinor: number | null;
  exchangeRateScaled: number | null;
  categoryName: string | null;
  parentCategoryName: string | null;
  debtName: string | null;
  creditName: string | null;
  goalName: string | null;
}

export interface ExportEntryRow {
  transactionId: number;
  amountMinor: number;
  accountName: string;
  accountKind: AccountKind;
}

/**
 * Every record dated in [from, to], oldest first, with its category (and parent) and
 * the debt, credit or savings goal it belongs to. Records of archived accounts are included.
 */
export function listTransactionsForExport(ex: DbExecutor, from: string, to: string): ExportTransactionRow[] {
  return ex.all<ExportTransactionRow>(sql`
    SELECT t.id AS id, t.type AS type, t.amount_minor AS amountMinor, t.local_date AS localDate,
      t.occurred_at AS occurredAt, t.note AS note, t.original_currency AS originalCurrency,
      t.original_amount_minor AS originalAmountMinor, t.exchange_rate_scaled AS exchangeRateScaled,
      c.name AS categoryName, p.name AS parentCategoryName,
      d.name AS debtName, cr.name AS creditName, g.name AS goalName
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    LEFT JOIN debts d ON d.id = t.debt_id
    LEFT JOIN credits cr ON cr.id = t.credit_id
    LEFT JOIN savings_goals g ON g.id = t.savings_goal_id
    WHERE t.local_date >= ${from} AND t.local_date <= ${to}
    ORDER BY t.occurred_at, t.id
  `);
}

/** The signed entries of the same records, with their account's name and kind. */
export function listEntriesForExport(ex: DbExecutor, from: string, to: string): ExportEntryRow[] {
  return ex.all<ExportEntryRow>(sql`
    SELECT e.transaction_id AS transactionId, e.amount_minor AS amountMinor, a.name AS accountName, a.kind AS accountKind
    FROM transaction_entries e
    JOIN transactions t ON t.id = e.transaction_id
    JOIN accounts a ON a.id = e.account_id
    WHERE t.local_date >= ${from} AND t.local_date <= ${to}
    ORDER BY e.id
  `);
}

/** Category names by ID (for the automatic extra/interest categories). */
export function categoryNames(ex: DbExecutor, ids: number[]): Map<number, string> {
  if (ids.length === 0) return new Map();
  const rows = ex.all<{ id: number; name: string }>(
    sql`SELECT id, name FROM categories WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`,
  );
  return new Map(rows.map((row) => [Number(row.id), row.name]));
}
