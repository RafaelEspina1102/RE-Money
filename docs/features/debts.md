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
| Pay / Collect | Floating card: amount, account, date/time, note → `debt_repay` / `debt_collect`. Partial payments allowed, and paying/collecting **more** than what's left is allowed (owner decision 2026-11-16, e.g. interest); the extra **counts as expense (borrowed) or income (lent)**, see [Extras](#extras-owner-rule-2026-12-03). Pay/Collect stays available after settling ("Pay extra"). | Mostly (MoneyWallet doesn't cap either, but doesn't count the extra separately). |
| Outstanding | `max(principal − Σ payments, 0)`, derived; extra = `max(Σ payments − principal, 0)`. Progress bar = paid / principal. "Settled" when 0. | Yes. |
| Deadline | Called **Deadline** in the forms (was "expiration"). Row shows "Deadline <date>", or "Past deadline since <date>" when past and not settled. | Yes (renamed). |
| Header | Totals to pay (borrowed outstanding) and to receive (lent outstanding). | Yes. |
| Filter | **All / Borrowed / Lent** under Add debt (owner request 2026-12-11). Filters the open, Settled and Archived lists; the header totals stay for both directions. Not saved between visits. | No (MoneyWallet has no filter). |
| Settled section | Active debts with nothing left go into a collapsible **Settled (n)** section below the open ones, closed by default (owner request 2026-12-11). They keep Collect extra / Pay extra. | No (MoneyWallet keeps them in the list). |
| Order | Open debts first; then the **nearest deadline** (overdue first, no deadline last); then the **lowest amount left**; then name. Settled at the bottom. Credits use the same order. | Owner decision 2026-11-16. |
| Archive | Hides from the active list into an "Archived" section; history stays. | Yes. |
| Delete | From the debt detail only; deletes the debt and every linked transaction atomically, restoring account balances. Records cannot delete them. | Yes, owner-only. |
| Detail | Debt detail card lists payments. Tap one to **edit** it (amount, account, date, note; overpaying is allowed) or use the trash icon to delete it. Tapping the original borrowing/lending opens the debt's own edit form. | Yes (MoneyWallet edits debt rows in its transaction editor). |

## Extras (owner rule 2026-12-03)

Paying more than was borrowed makes the extra an **expense**; receiving more than was lent makes it **income**.

| Rule | Behaviour |
|---|---|
| Storage | None. The payment stays one `debt_repay`/`debt_collect` row with its full amount and one entry. The split is derived by `debtExtrasSql` / `ledgerPartsSql` in `ledgerRepository.ts`. |
| Which payment | A debt's payments are taken oldest first (`occurred_at`, then `id`). What goes past the principal is the extra of the payment that went past it, in that payment's month. Editing the debt's amount or an older payment can therefore change past months. |
| Category | Automatic: "Debt interest" (expense) and "Lending interest" (income), created when first needed, or an active category with that name is reused. Found again by the ID in `app_settings` (`debt_extra_expense_category`, `debt_extra_income_category`), so they can be renamed or restyled. If archived, extras keep using them. |
| Records | Two rows with the same transaction ID: the debt part and the extra (`part: "extra"`, "<account> · Extra on <debt>"). A payment that is all extra shows only the extra. Both are linked to the debt and managed there. A category filter matches only the extra. |
| Totals | The extra is in Expense/Income totals, Analysis and Budget. Cash Flow shows it under Expenses/Income and only the rest under Debt repaid/collected. Account balances and debt progress use the full payment. |
| Older data | Applies to every debt, including ones overpaid before this rule. `ensureDebtExtraCategories` runs on app open, after debt writes, and in backup and bin restore. |

## Credits (credit card / bill)

Not in MoneyWallet. A credit has name, amount owed, optional due date, note. Creating it moves no cash.
**Pay** uses the same payment card → `credit_payment` (−A). Outstanding = owed − Σ payments; same
progress bar, deadline, order, archive, detail and delete-with-history rules as debts. Unlike debts,
credit payments still **cannot exceed** what's left (overpaying was only requested for debts).

## Credit accounts (owner rule 2026-11-19)

Not in MoneyWallet. An account has `kind` `cash` (regular) or `credit`, chosen when it is created and fixed
after. A credit account's `opening_balance_minor` is its **credit limit**, so its derived balance is the
**available credit**. Credit accounts are listed in their own Accounts section and are **not** counted in
Total balance (Records summary, Accounts/Categories header).

| Rule | Behaviour |
|---|---|
| Allowed uses | Expense account, and **From** of a transfer. Not income, not transfer **To** (so never credit → credit), not debts, savings, or payment accounts (`requireCashAccount`). |
| Expense from it (+ screen, recurrence, or Debt → Credit → Expense) | Ordinary `expense` transaction (counts as an expense, in budgets and Analysis) **plus** a credit: name = category name, icon = category icon, amount = expense, `account_id` = credit account, `source_transaction_id` = the expense. |
| Transfer from it (+ screen, recurrence, or Debt → Credit → Transfer) | Ordinary `transfer` (credit −A, regular +A) plus a credit named **"Transfer to <account>"**. |
| Deadline | One month after today (+ screen / Add credit; Add credit lets the user change or clear it). Recurrence occurrences: one month after the occurrence. Clamped to month end. |
| Payment | `credit_payment` with **two entries**: −A on the paying regular account, +A on the credit account (replenishes it). Hand-entered credits keep one entry. Still capped at what's left. |
| Records | The source expense/transfer is shown normally but is *linked* to its credit: edit/delete it via the credit. Editing the credit's amount updates the source amount; deleting the credit deletes the source and payments (undoable). |
| Cash flow | A transaction whose entries are all on credit accounts (a credit-card expense) is left out of Cash Flow; the payment is the cash outflow. |
| Reset records | Regular accounts go to 0; credit accounts keep their limit (fully available again). |

### Secured credit cards (owner request 2026-12-11)

A credit account can have **one security deposit**: the money the bank holds for a secured card. It is
entered in the account form (switch **Secured card**: deposit + **Paid from** regular account), when the
account is created or later in its edit form. The credit limit is still the account's opening balance.

| Rule | Behaviour |
|---|---|
| Storage | A `lent` debt named **"Security deposit · <card>"** (icon `landmark`, no deadline), `account_id` = the paying regular account, `debts.secured_account_id` = the credit account (unique, `ON DELETE SET NULL`). Funding is an ordinary `debt_lend` (−deposit on the paying account). No new transaction type. |
| Money | Leaves the paying account and Total balance; counted in Debt to receive and Cash Flow (lending), never as an expense. The card's available credit is unaffected. |
| Changes | Edit the amount, record the refund (Collect), archive or delete it from Debts like any debt. The account form shows it read-only with **Open security deposit**. Renaming the card renames the debt if its name was still the automatic one. |
| Accounts list | A secured card shows "Secured · deposit <outstanding>" while the bank still holds some of it. |
| Delete card | An unused card (no entries/recurrences) is deleted **with** its deposit and the deposit's records (one Undo restores both). If a refund was already collected, the card is archived instead. Archiving the card leaves the deposit in Debts. |
| Diagnostics | A debt with `secured_account_id` must be `lent` and point to a credit account. |

Add credit (Debt → Credit) no longer creates hand-entered credits; existing ones still work and can be edited.
`credits.source_transaction_id` has no foreign key (credits ↔ transactions would reference each other);
`src/db/diagnostics.ts` checks it, the two-entry payments and the allowed uses.

## Code

`src/features/debts/**`, `src/features/credits/**`; screen `src/app/(drawer)/debts.tsx` (Debt | Credit tabs);
modals in `src/app/(modals)/`: `debt.tsx`, `credit.tsx`, `payment.tsx`, `debt-detail.tsx` (both kinds).
