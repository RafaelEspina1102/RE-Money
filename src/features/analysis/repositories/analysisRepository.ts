import { sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import type { CategoryKind, TransactionType } from "@/db/schema";

import { ledgerPartsSql, visibleTransactionSql } from "../../transactions/repositories/ledgerRepository";

/** Records that only use archived accounts are hidden from analysis, as in Records. */
const VISIBLE = visibleTransactionSql(sql.raw("t.id"));

export interface CategoryTotalRow {
  rootId: number;
  rootName: string;
  rootIcon: string;
  rootColor: string;
  total: number;
}

/**
 * Income/expense (debt extras included) grouped by top-level category (children
 * roll into their parent). Categories hidden from reports — or whose parent is hidden —
 * are excluded, like MoneyWallet's `show_report`.
 */
export function categoryTotals(ex: DbExecutor, kind: CategoryKind, period: string): CategoryTotalRow[] {
  return ex.all<CategoryTotalRow>(sql`
    SELECT root.id AS rootId, root.name AS rootName, root.icon AS rootIcon, root.color AS rootColor,
      SUM(t.amount_minor) AS total
    FROM ${ledgerPartsSql} t
    JOIN categories c ON c.id = t.category_id
    JOIN categories root ON root.id = COALESCE(c.parent_id, c.id)
    WHERE t.type = ${kind} AND t.period = ${period}
      AND c.show_in_reports = 1 AND root.show_in_reports = 1
      AND ${VISIBLE}
    GROUP BY root.id
    HAVING total > 0
    ORDER BY total DESC
  `);
}

/** Every movement by type; a debt payment's extra counts as expense/income, the rest as the payment. */
export function typeTotals(ex: DbExecutor, period: string): { type: TransactionType; total: number; count: number }[] {
  return ex.all(sql`
    SELECT type, SUM(amount_minor) AS total, COUNT(*) AS count
    FROM ${ledgerPartsSql} t WHERE period = ${period}
      AND ${VISIBLE}
      -- Spending on a credit account moves no cash until the credit is paid.
      AND NOT (
        EXISTS (SELECT 1 FROM transaction_entries e JOIN accounts a ON a.id = e.account_id
          WHERE e.transaction_id = t.id AND a.kind = 'credit')
        AND NOT EXISTS (SELECT 1 FROM transaction_entries e JOIN accounts a ON a.id = e.account_id
          WHERE e.transaction_id = t.id AND a.kind = 'cash')
      )
    GROUP BY type
  `);
}

/** Monthly income/expense in [fromPeriod, toPeriod], honouring `show_in_reports`. */
export function monthlyTotals(
  ex: DbExecutor,
  fromPeriod: string,
  toPeriod: string,
  rootCategoryId?: number,
): { period: string; income: number; expense: number }[] {
  const categoryFilter =
    rootCategoryId !== undefined ? sql`AND (c.id = ${rootCategoryId} OR c.parent_id = ${rootCategoryId})` : sql``;
  return ex.all(sql`
    SELECT t.period AS period,
      SUM(CASE WHEN t.type = 'income' THEN t.amount_minor ELSE 0 END) AS income,
      SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor ELSE 0 END) AS expense
    FROM ${ledgerPartsSql} t
    JOIN categories c ON c.id = t.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    WHERE t.type IN ('income', 'expense')
      AND t.period >= ${fromPeriod} AND t.period <= ${toPeriod}
      AND c.show_in_reports = 1 AND COALESCE(p.show_in_reports, 1) = 1
      AND ${VISIBLE}
      ${categoryFilter}
    GROUP BY t.period
  `);
}
