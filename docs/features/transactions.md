# Transactions

> Behaviour reference: MoneyWallet `transactions` / `transfers` tables and `NewEditTransactionActivity`.
> Binding ledger rules: [`architecture.md`](../architecture.md) §10.

## How MoneyWallet does it

- One `transactions` row per wallet movement: `money` (positive integer), `direction` (1 = income,
  0 = expense), `category` (always required), `wallet`, `date`, `note`, optional `debt` / `saving` link,
  `confirmed`, `count_in_total`.
- A transfer is a `transfers` row pointing at two transaction rows (an expense out of the source wallet
  and an income into the destination), both using the hidden `system::transfer` category.
- Wallet balance = `start_money + Σ((direction·2 − 1) · money)` over rows that are confirmed, counted in
  total, and **dated on or before now**. Future-dated rows are stored but do not move the balance yet.
- Deleting a transaction removes it everywhere (balance, overview, budget) because nothing is cached.
- Debt and saving transactions are ordinary rows with a system category; they are edited through the
  same screen but opened from the debt/saving.

## How RE-Money does it

| Aspect | RE-Money behaviour | Same as MoneyWallet? |
|---|---|---|
| Storage | `transactions` header (`type`, positive `amount_minor`, dates, links) + signed `transaction_entries`. | Different model, same meaning. `type` replaces direction + system category. |
| Kinds | `income`, `expense`, `transfer` from the + button; `debt_*`, `credit_payment`, `savings_*` only from their owning feature. | Yes (MoneyWallet uses system categories for the same split). |
| Category | Required for income/expense and must match the kind. Subcategories may be picked. Not used for any other type. | Yes, minus system categories. |
| Transfer | One header + two entries (−A source, +A destination). Never income or expense. Same account rejected. | Yes. Transfer fees are not modelled (record a separate expense). |
| Balance | `opening_balance + Σ entries` where the entry's `local_date ≤ as-of date`. Current balance uses today, so **future-dated transactions do not affect today's balance** but do appear in their month. | Yes (MoneyWallet's `date <= now` rule). |
| Edit | Ordinary transactions fully editable; type is immutable; entries are replaced inside one SQLite transaction. | Yes. |
| Delete | Ordinary transactions delete from Records with confirmation; entries cascade; every total re-derives. | Yes. |
| Linked rows | Debt/credit/savings rows appear in Records but are edited/deleted from the owning feature. | Stricter than MoneyWallet (owner decision §2.2). |
| Confirmed / count-in-total flags | Not implemented. | Dropped: not in the product spec. |
| Default account | The + screen pre-selects the **last account used** (the From account for a transfer). The category is never remembered. | Owner decision. |
| Negative balance | Allowed, never blocked (as in MoneyWallet). The + screen and payment cards warn when money leaving an account would put it below zero, and the Accounts list flags negative accounts. | Yes, plus a warning (architecture A-02). |
| Unsaved changes | Closing any form with changes (✕, Cancel, backdrop, Android back) asks "Discard changes?". | RE-Money addition (architecture §6.10). |
| Duplicate a record | Not offered. | Same: MoneyWallet has no duplicate action. |

## Records filter (owner request 2026-11-21)

The bar under the Records header opens a sheet to tick any mix of **accounts** and **categories**
(expense and income). Ticking a parent category ticks its subcategories too; they can then be unticked one
by one, so the filter always holds exact category IDs. The filter is kept while the app is open (also when
changing month) and is not saved.

- A record matches if it has an entry on a ticked account (when any are ticked) **and** its category is
  ticked (when any are ticked). A category filter therefore hides transfers and debt/credit/savings rows.
- **Expense / Income** = totals of the matching income/expense records.
- **Total balance** = end-of-month balance of the ticked regular accounts (all active regular accounts when
  none are ticked). Credit accounts can be ticked to filter records but are never in Total balance.
- Accounts tab: the total has its own account filter (regular accounts only) for Total balance, Total
  expenses and Total income, all-time.

Example: Cash + PNB with Salary, Gas and Food → Income = Salary into Cash or PNB, Expense = Gas + Food
from Cash or PNB, Total balance = Cash + PNB.

## Archived accounts (owner decision 2026-11-21)

Archiving an account removes it from Total balance (Records, Analysis and Accounts headers) and hides
every record whose entries are **all** on archived accounts, in Records, the header totals, Analysis and
Budget (`visibleTransactionSql` in `ledgerRepository.ts`). Nothing is deleted or changed. A record that
also touches an active account (e.g. a transfer from the archived account into Cash) stays visible, so
that account's balance still adds up. Debt, credit and savings progress still count payments made with the
archived account. Records with no entries (a debt recorded without an account) always show. Restoring the
account brings everything back. Archived accounts are listed in Recently deleted → Archived.

## Entry form (the + button)

Top bar `✕ Cancel` / `✓ Save` → `Income | Expense | Transfer` → Account + Category (or From + To) →
optional note → calculator keypad (digits, `.`, `+`, `−`, backspace; evaluated in minor units) → date
and time (defaults to now, editable). Save is disabled until the amount is positive and required pickers
are set. Each form instance has an idempotency key so a double tap cannot insert twice.

## Code

- `src/features/transactions/repositories/ledgerRepository.ts` — header + entry writes for every type.
- `src/features/transactions/services/transactionService.ts` — create/update/delete ordinary rows.
- `src/features/transactions/services/recordsService.ts` — month list and Records header summary (both take a `RecordFilter`).
- `src/features/transactions/components/RecordFilterBar.tsx` — the filter bar and sheet (`MultiSelectSheet` in `Pickers.tsx`).
