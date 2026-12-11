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
| Several accounts | An income/expense can be shared by several regular accounts: one header, one entry per account (see below). | RE-Money addition (owner request 2026-12-11). MoneyWallet needs one transaction per wallet. |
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
- **Expense / Income** = totals of the matching income/expense records. With an account filter, a record shared
  by several accounts counts only the part of the ticked accounts (`sumByType`).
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

## Paid from several accounts (owner request 2026-12-11)

Not in MoneyWallet. The owner pays one purchase with Cash and Coins and wants one record. On the + screen
(new or edit), an income or expense on a regular account shows **+ Add another account**:

| Rule | Behaviour |
|---|---|
| Amounts | The keypad holds the **total**. Each added account gets its own part (calculator text); the **first account pays (or gets) the rest**, shown live. The rest must stay above 0. |
| Storage | One `transactions` row (amount = total, one category) and one entry per account: first account ±rest (inserted first, so it's the lowest entry ID), then each other account ±its part. No schema change. |
| Accounts | All different, all **regular**: a credit account pays alone, so card purchases, their credits and installments are unchanged. An archived account a record already used may stay on edit. |
| Not offered | Transfers, recurrences, debt/credit/savings payments. |
| Records | One row, subtitle "Cash + Coins", the total amount. The record card lists each account's part. Search by account name finds it. |
| Totals | Analysis, Budget, Cash flow, the day net and search-by-amount use the total. Balances come from the entries. With an account filter, Records and Accounts totals (and search totals) count only the chosen accounts' part. |
| CSV | One row per account with its part, so columns still add up. |
| Bulk actions | Category and Date keep every account. **Account** is refused when a shared record is selected ("…edit them one at a time"). |
| Integrity | `diagnostics.ts`: income/expense have ≥ 1 entries on different accounts, each with the right sign, adding up to ±amount; more than one only on regular accounts. Restore (backup or bin) enforces it, so a backup with shared records can't be restored into 1.7.0 or older. |

Code: `splits` on `TransactionInput` / `TransactionFormValues` / `EntryValues` (`buildOrdinaryCommand`, `readTransactionValues`
in `transactionService.ts`), `RecordRow.parts` (`recordsService.ts`), the split rows in `src/shared/components/EntryForm.tsx`
(`allowSplits`, + screen only).

## Spreadsheet export (owner request 2026-12-11)

Not in MoneyWallet. Settings → Backup → **Export records (CSV)…** picks a range (This month, Last month, This
year, Last year, All time, or chosen dates) and opens the share sheet with `re-money-records-<from>_<to>.csv`.

| Rule | Behaviour |
|---|---|
| Rows | One per record, oldest first, split like Records: a payment with an extra or interest gives a second row, and a record shared by several accounts gives one row per account. Records of archived accounts are included. |
| Columns | Date, Time, Type, Category, Parent category, Account, To account, Amount, Signed amount, Currency, Note, Linked to, Original amount, Original currency, Exchange rate. |
| Numbers | Plain decimals (`1234.50`, `.` separator, no grouping) with the currency's decimal places, so spreadsheets read them as numbers. *Signed amount* is the effect on your money: + income, − expense, 0 transfers. |
| Format | UTF-8 with BOM (so Excel shows ₱), RFC 4180 quoting, CRLF line ends. Text starting with `= + - @` gets a leading `'` so spreadsheets don't run it as a formula. |
| Not a backup | It can't be restored; JSON / `.db` backups are separate. |

Code: `src/features/transactions/{repositories/exportRepository,services/csvExportService}.ts`,
`src/shared/lib/{csv,shareFile}.ts`, `src/features/settings/components/CsvExportCard.tsx`, route `(modals)/csv-export.tsx`.

## Search (owner request 2026-12-11)

MoneyWallet's `SearchActivity` searches every transaction with `LIKE '%text%'` on description, category,
date, amount and note, newest first. RE-Money does the same from Records: the 🔍 button next to the filter
opens a search field (250 ms after typing stops; ✕ or Android Back closes it).

| Rule | Behaviour |
|---|---|
| Months | **All months** (owner choice). The month switcher and month totals are replaced by "N records found" with that list's Expense and Income. Closing the search goes back to the month. |
| Matches | Case-insensitive *contains* on the note, category, parent category, any account of the record, the debt / credit / savings goal name, the date (`2026-12`, `12-25`) and the type label (Income, Transfer…). If the text reads as an amount (`250`, `1,250.50`), records of exactly that amount match too. `%`, `_` and `\` are literal. |
| Filter | The Records filter still applies. Records hidden by archived accounts stay hidden (`visibleTransactionSql`). |
| Limit | The newest **300** records; past that the header says "Showing the newest 300. Add more words or a filter." Totals cover the records listed. |
| Rows | Same as Records: a payment with an extra or interest shows two rows. |

## Bulk actions (owner request 2026-12-11)

Not in MoneyWallet. In Records (month view or search results), **long-press** a record to start selecting;
tap to add or remove; **Select all** takes every selectable record listed. The filter row becomes a selection
bar: ✕ · "N selected" · Select all, then **Delete · Category · Account · Date**. ✕, Android Back, another month,
filter or search, or a finished action clears the selection.

| Rule | Behaviour |
|---|---|
| Selectable | Ordinary income, expense and transfer records only (`row.linked === null`). Debt, credit and savings records, their extra/interest rows, and card purchases that belong to a credit can't be selected; long-pressing one says where to change it. |
| Delete | Confirmed. One `runWrite`: **one** bin entry ("N records", the date range) with every row, then each record is deleted. One Undo or one Recently deleted restore brings them all back with the same IDs. A single record uses the normal delete. |
| Category | Only when the selection is all expenses or all incomes ("Choose only expenses or only incomes…"). Lists that kind's active categories. |
| Account | Not when a transfer or a record shared by several accounts is selected. With any income selected, only regular accounts are listed. Expenses moved to a credit account get a credit each (default deadline), exactly as an edit would. |
| Date | One date; each record keeps its own time of day (`withLocalDate`). A future date makes them Scheduled. |
| Edits | Confirmed ("Change N records to Food?"), all or nothing, and not undoable (same as editing one record). Each record goes through the single-edit path (`applyTransactionUpdate`), so validation, archived-account rules and credit creation are identical. |

## Code

- `src/features/transactions/repositories/ledgerRepository.ts` — header + entry writes for every type.
- `src/features/transactions/services/transactionService.ts` — create/update/delete ordinary rows.
- `src/features/transactions/services/recordsService.ts` — month list and Records header summary (both take a `RecordFilter`).
- `src/features/transactions/components/RecordFilterBar.tsx` — the filter bar and sheet (`MultiSelectSheet` in `Pickers.tsx`).
- `transactionService.ts`: `applyTransactionUpdate` (one edit, inside a write), `bulkDeleteTransactions`, `bulkUpdateTransactions`.
- `recordsService.ts`: `searchRecords` (`SEARCH_LIMIT`, `containsPattern`), `groupRecordsByDate`.
- `src/features/transactions/components/{RecordsScreen,RecordSelectionBar,BulkEditSheet,RecordSearchField}.tsx`;
  `SearchSummaryHeader` in `PeriodSummaryHeader.tsx`. The Records screen holds the filter, search and selection state.
