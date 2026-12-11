import type { DbExecutor } from "@/db/client";
import { interestShare, totalToPay } from "@/shared/lib/installments";

import { findAccount } from "../../accounts/repositories/accountRepository";
import {
  findEntries,
  findLinkedTransactions,
  type LedgerEntry,
  replaceLedgerEntries,
} from "../../transactions/repositories/ledgerRepository";
import { findCredit, listCreditRows } from "../repositories/creditRepository";

/**
 * A card credit's payment takes A from the paying account and gives the card back
 * A minus that payment's interest share, so over the whole plan the card gets back
 * exactly the price (owner decision 2026-12-11). Shares depend on the order of the
 * payments (oldest first, like `extrasSql`), so every payment of the credit is
 * re-split after any payment or plan change. Run inside `runWrite`.
 */
export function syncCreditPaymentEntries(tx: DbExecutor, creditId: number): void {
  const credit = findCredit(tx, creditId);
  if (!credit || credit.accountId === null) return;
  const total = totalToPay(credit, credit.initialOwedMinor);
  // findLinkedTransactions is newest first; shares are taken oldest first.
  const payments = findLinkedTransactions(tx, { creditId })
    .filter((t) => t.type === "credit_payment")
    .reverse();
  const entries = findEntries(
    tx,
    payments.map((t) => t.id),
  );
  let paidBefore = 0;
  for (const payment of payments) {
    const share = interestShare(paidBefore, payment.amountMinor, credit.initialOwedMinor, total);
    paidBefore += payment.amountMinor;
    const current = entries.filter((entry) => entry.transactionId === payment.id);
    const paying = current.find((entry) => entry.accountId !== credit.accountId && entry.amountMinor < 0);
    if (!paying) continue; // malformed; diagnostics report it
    const expected: LedgerEntry[] = [{ accountId: paying.accountId, amountMinor: -payment.amountMinor }];
    if (payment.amountMinor - share > 0) {
      expected.push({ accountId: credit.accountId, amountMinor: payment.amountMinor - share });
    }
    const same =
      current.length === expected.length &&
      expected.every((want) => current.some((have) => have.accountId === want.accountId && have.amountMinor === want.amountMinor));
    if (!same) replaceLedgerEntries(tx, payment.id, expected);
  }
}

/**
 * Re-splits every card credit's payments, e.g. after the bin restores a payment that
 * was saved before a plan changed. Writes only what differs.
 */
export function syncAllCreditPaymentEntries(tx: DbExecutor): void {
  for (const credit of listCreditRows(tx)) {
    if (credit.accountId !== null && findAccount(tx, credit.accountId)) {
      syncCreditPaymentEntries(tx, credit.id);
    }
  }
}
