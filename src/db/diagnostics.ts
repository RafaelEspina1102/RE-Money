import { sql } from "drizzle-orm";

import type { DbExecutor } from "./client";

export interface IntegrityViolation {
  check: string;
  ids: number[];
}

/**
 * Read-only ledger checks (architecture §10.11, §12.12). Never repairs data.
 * Used at startup in development and by backup restore, which refuses to
 * commit a backup that breaks these rules.
 */
const CHECKS: { check: string; query: ReturnType<typeof sql> }[] = [
  {
    // One entry, or several on different regular accounts (shared record, owner decision 2026-12-11).
    check: "income/expense must have entries on different accounts with the right sign adding up to the amount (several only on regular accounts)",
    query: sql`SELECT t.id FROM transactions t
      WHERE t.type IN ('income','expense') AND (
        (SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) = 0
        OR (SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id)
          <> (SELECT COUNT(DISTINCT e.account_id) FROM transaction_entries e WHERE e.transaction_id = t.id)
        OR EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id
          AND (CASE WHEN t.type = 'income' THEN e.amount_minor <= 0 ELSE e.amount_minor >= 0 END))
        OR (SELECT SUM(e.amount_minor) FROM transaction_entries e WHERE e.transaction_id = t.id)
          <> (CASE WHEN t.type = 'income' THEN t.amount_minor ELSE -t.amount_minor END)
        OR ((SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) > 1
          AND EXISTS (SELECT 1 FROM transaction_entries e JOIN accounts a ON a.id = e.account_id
            WHERE e.transaction_id = t.id AND a.kind = 'credit'))
      )`,
  },
  {
    check: "transfer must have two entries on different accounts summing to zero",
    query: sql`SELECT t.id FROM transactions t WHERE t.type = 'transfer' AND (
      (SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) <> 2
      OR (SELECT SUM(amount_minor) FROM transaction_entries e WHERE e.transaction_id = t.id) <> 0
      OR (SELECT COUNT(DISTINCT account_id) FROM transaction_entries e WHERE e.transaction_id = t.id) <> 2
      OR NOT EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id AND e.amount_minor = t.amount_minor))`,
  },
  {
    check: "linked movement must have one entry with the right sign",
    query: sql`SELECT t.id FROM transactions t
      WHERE (t.type IN ('debt_repay','debt_collect','savings_deposit','savings_withdraw')
        OR t.type = 'credit_payment' AND (SELECT account_id FROM credits c WHERE c.id = t.credit_id) IS NULL)
      AND ((SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) <> 1
        OR EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id AND e.amount_minor <>
          CASE WHEN t.type IN ('debt_collect','savings_withdraw') THEN t.amount_minor ELSE -t.amount_minor END))`,
  },
  {
    check: "credit-account credit payment must take from a regular account and give back to its credit account",
    query: sql`SELECT t.id FROM transactions t JOIN credits c ON c.id = t.credit_id
      WHERE t.type = 'credit_payment' AND c.account_id IS NOT NULL AND c.total_minor IS NULL AND (
        (SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) <> 2
        OR NOT EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id
          AND e.account_id = c.account_id AND e.amount_minor = t.amount_minor)
        OR NOT EXISTS (SELECT 1 FROM transaction_entries e JOIN accounts a ON a.id = e.account_id
          WHERE e.transaction_id = t.id AND a.kind = 'cash' AND e.amount_minor = -t.amount_minor))`,
  },
  {
    // With interest, the card gets back the payment minus its interest share (owner decision 2026-12-11).
    check: "card installment payment must take from a regular account and give back at most the payment to its credit account",
    query: sql`SELECT t.id FROM transactions t JOIN credits c ON c.id = t.credit_id
      WHERE t.type = 'credit_payment' AND c.account_id IS NOT NULL AND c.total_minor IS NOT NULL AND (
        (SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) NOT IN (1, 2)
        OR EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id
          AND e.account_id <> c.account_id AND e.amount_minor <> -t.amount_minor)
        OR EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id
          AND e.account_id = c.account_id AND (e.amount_minor <= 0 OR e.amount_minor > t.amount_minor))
        OR NOT EXISTS (SELECT 1 FROM transaction_entries e JOIN accounts a ON a.id = e.account_id
          WHERE e.transaction_id = t.id AND a.kind = 'cash' AND e.amount_minor = -t.amount_minor))`,
  },
  {
    check: "installment plan must have 2-120 installments and a first due date, and a total above the amount only with a plan",
    query: sql`SELECT id FROM (
      SELECT d.id, d.installment_count AS n, d.total_minor AS total, d.principal_minor AS amount, d.due_date AS due FROM debts d
      UNION ALL
      SELECT c.id, c.installment_count, c.total_minor, c.initial_owed_minor, c.due_date FROM credits c
    ) WHERE (n IS NOT NULL AND (n < 2 OR n > 120 OR due IS NULL))
      OR (total IS NOT NULL AND (n IS NULL OR total <= amount))`,
  },
  {
    check: "credit-account credit must point to its expense/transfer from that credit account, for the same amount",
    query: sql`SELECT c.id FROM credits c WHERE c.source_transaction_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM transactions t JOIN transaction_entries e ON e.transaction_id = t.id
      WHERE t.id = c.source_transaction_id AND t.type IN ('expense','transfer')
        AND t.amount_minor = c.initial_owed_minor AND e.account_id = c.account_id AND e.amount_minor < 0)`,
  },
  {
    check: "credit accounts can't receive income or transfers, or be used by debts and savings",
    query: sql`SELECT DISTINCT t.id FROM transactions t
      JOIN transaction_entries e ON e.transaction_id = t.id
      JOIN accounts a ON a.id = e.account_id AND a.kind = 'credit'
      WHERE t.type IN ('income','debt_borrow','debt_lend','debt_repay','debt_collect','savings_deposit','savings_withdraw')
        OR (t.type = 'transfer' AND e.amount_minor > 0)
        OR (t.type = 'credit_payment' AND e.amount_minor < 0)`,
  },
  {
    check: "security deposit must be a lending linked to a credit account",
    query: sql`SELECT d.id FROM debts d LEFT JOIN accounts a ON a.id = d.secured_account_id
      WHERE d.secured_account_id IS NOT NULL AND (d.direction <> 'lent' OR a.kind IS NOT 'credit')`,
  },
  {
    check: "debt funding must have at most one entry with the right sign",
    query: sql`SELECT t.id FROM transactions t WHERE t.type IN ('debt_borrow','debt_lend')
      AND ((SELECT COUNT(*) FROM transaction_entries e WHERE e.transaction_id = t.id) > 1
        OR EXISTS (SELECT 1 FROM transaction_entries e WHERE e.transaction_id = t.id AND e.amount_minor <>
          CASE WHEN t.type = 'debt_borrow' THEN t.amount_minor ELSE -t.amount_minor END))`,
  },
  {
    check: "category kind must match transaction type",
    query: sql`SELECT t.id FROM transactions t JOIN categories c ON c.id = t.category_id WHERE c.kind <> t.type`,
  },
  {
    check: "debt event type must match debt direction",
    query: sql`SELECT t.id FROM transactions t JOIN debts d ON d.id = t.debt_id
      WHERE (d.direction = 'borrowed' AND t.type NOT IN ('debt_borrow','debt_repay'))
         OR (d.direction = 'lent' AND t.type NOT IN ('debt_lend','debt_collect'))`,
  },
  {
    check: "debt may have at most one funding transaction equal to its principal",
    query: sql`SELECT d.id FROM debts d WHERE
      (SELECT COUNT(*) FROM transactions t WHERE t.debt_id = d.id AND t.type IN ('debt_borrow','debt_lend')) > 1
      OR EXISTS (SELECT 1 FROM transactions t WHERE t.debt_id = d.id AND t.type IN ('debt_borrow','debt_lend') AND t.amount_minor <> d.principal_minor)`,
  },
  // No debt-overpayment check: debts may be overpaid (owner decision 2026-11-16).
  {
    check: "credit payments must not exceed the amount owed (with a plan, its total)",
    query: sql`SELECT c.id FROM credits c WHERE COALESCE((SELECT SUM(amount_minor) FROM transactions t
      WHERE t.credit_id = c.id), 0) > COALESCE(c.total_minor, c.initial_owed_minor)`,
  },
  {
    check: "savings progress must not be negative",
    query: sql`SELECT g.id FROM savings_goals g WHERE COALESCE((SELECT SUM(CASE WHEN type = 'savings_deposit'
      THEN amount_minor ELSE -amount_minor END) FROM transactions t WHERE t.savings_goal_id = g.id), 0) < 0`,
  },
  {
    check: "budget must be on a top-level expense category",
    query: sql`SELECT b.id FROM budgets b JOIN categories c ON c.id = b.category_id
      WHERE c.kind <> 'expense' OR c.parent_id IS NOT NULL`,
  },
  {
    check: "recurrence category kind must match its type",
    query: sql`SELECT r.id FROM recurrences r JOIN categories c ON c.id = r.category_id WHERE c.kind <> r.type`,
  },
  {
    check: "subcategory must have a top-level parent of the same kind",
    query: sql`SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id
      WHERE p.kind <> c.kind OR p.parent_id IS NOT NULL`,
  },
];

export function findIntegrityViolations(ex: DbExecutor): IntegrityViolation[] {
  const violations: IntegrityViolation[] = [];
  for (const { check, query } of CHECKS) {
    const ids = ex.all<{ id: number }>(query).map((row) => Number(row.id));
    if (ids.length > 0) violations.push({ check, ids });
  }
  return violations;
}

/** Development-only startup diagnostic: logs violations with IDs, never repairs. */
export function logIntegrityViolations(ex: DbExecutor): void {
  try {
    const violations = findIntegrityViolations(ex);
    for (const violation of violations) {
      console.warn(`[RE-Money integrity] ${violation.check}: ids ${violation.ids.join(", ")}`);
    }
  } catch (error) {
    console.warn("[RE-Money integrity] diagnostics failed to run", error);
  }
}
