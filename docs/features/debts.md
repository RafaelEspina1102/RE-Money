# Debts and credits

> Behaviour reference: MoneyWallet `debts` table, `SQLDatabase.insertDebt/updateDebt/deleteDebt/getDebts`,
> `DebtCursorAdapter`, `DebtListFragment`.

## Naming

MoneyWallet uses **Debt** = money you owe and **Credit** = money someone owes you (you lent it). RE-Money's
product spec uses **Debt** for both directions (`borrowed` / `lent`) and **Credit** for a credit-card style
liability. Keep the RE-Money names in code and UI.

## How MoneyWallet does it

- A debt has `type` (DEBT / CREDIT), description, icon, `money`, `date`, optional `expiration_date`,
  `wallet`, note, `archived`.
- Creating it can insert a **master transaction** into the wallet (borrowed → income-direction, lent →
  expense-direction, using system categories). Editing the debt keeps the master transaction in sync.
- Pay (for DEBT) / Receive (for CREDIT) opens the transaction form pre-filled with the `paid_debt` /
  `paid_credit` system category and the debt link.
- **Progress** = Σ payments. The row shows the amount, a progress bar, "X left to settle" or "Settled",
  and "expires on" / "ended on" for the expiration date.
- The list header shows totals **to pay** and **to receive**; archived debts are a separate section.
- Deleting a debt deletes all its transactions.

## How RE-Money does it

| Aspect | RE-Money behaviour | Same as MoneyWallet? |
|---|---|---|
| Directions | `borrowed` (you owe) and `lent` (you are owed). Immutable after creation. | Yes. |
| Fields | Name, amount, date, optional due date, optional account, note, icon. | Yes (no place/people). |
| Creation with account | Inserts `debt_borrow` (+A) or `debt_lend` (−A) in the same SQLite transaction. Shows in Records and moves the account. Not income/expense. | Yes (master transaction). |
| Creation without account | Only the debt row; no cash moves. | Yes. |
| Edit amount | Updates principal and the funding transaction together. May go below what was already paid (that becomes an overpayment). | Yes (sync). |
| Pay / Collect | Floating card: amount, account, date/time, note → `debt_repay` / `debt_collect`. Partial payments allowed, and paying/collecting **more** than what's left is allowed (owner decision 2026-11-16, e.g. interest); the extra is shown as "paid/received more than the amount" and is not income/expense. Pay/Collect stays available after settling ("Pay extra"). | Yes (MoneyWallet doesn't cap either). |
| Outstanding | `max(principal − Σ payments, 0)`, derived; extra = `max(Σ payments − principal, 0)`. Progress bar = paid / principal. "Settled" when 0. | Yes. |
| Deadline | Called **Deadline** in the forms (was "expiration"). Row shows "Deadline <date>", or "Past deadline since <date>" when past and not settled. | Yes (renamed). |
| Header | Totals to pay (borrowed outstanding) and to receive (lent outstanding). | Yes. |
| Order | Open debts first; then the **nearest deadline** (overdue first, no deadline last); then the **lowest amount left**; then name. Settled at the bottom. Credits use the same order. | Owner decision 2026-11-16. |
| Archive | Hides from the active list into an "Archived" section; history stays. | Yes. |
| Delete | From the debt detail only; deletes the debt and every linked transaction atomically, restoring account balances. Records cannot delete them. | Yes, owner-only. |
| Detail | Debt detail card lists payments. Tap one to **edit** it (amount, account, date, note; still can't overpay) or use the trash icon to delete it. Tapping the original borrowing/lending opens the debt's own edit form. | Yes (MoneyWallet edits debt rows in its transaction editor). |

## Credits (credit card / bill)

Not in MoneyWallet. A credit has name, amount owed, optional due date, note. Creating it moves no cash.
**Pay** uses the same payment card → `credit_payment` (−A). Outstanding = owed − Σ payments; same
progress bar, deadline, order, archive, detail and delete-with-history rules as debts. Unlike debts,
credit payments still **cannot exceed** what's left (overpaying was only requested for debts).

## Code

`src/features/debts/**`, `src/features/credits/**`; screen `src/app/(drawer)/debts.tsx` (Debt | Credit tabs);
modals in `src/app/(modals)/`: `debt.tsx`, `credit.tsx`, `payment.tsx`, `debt-detail.tsx` (both kinds).
