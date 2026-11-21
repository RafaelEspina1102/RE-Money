# Recently deleted (Undo)

> Owner request 2026-11-16. Not in MoneyWallet (it only has a sync-oriented `deleted` flag).

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | What can be undone? | Every delete: records, debt/credit payments, savings deposits/withdrawals, debts/credits/goals with their history, accounts, categories (including archiving), budgets, recurrences. |
| 2 | How long? | 2 days, then removed for good. |
| 3 | Where? | An **Undo** bar for 8 seconds after a delete, and **Recently deleted** in the sidebar (Restore / Delete now / Empty bin). |
| 4 | Resets | *Reset records only* is undoable for 2 days. *Reset everything* is not, and it empties the bin. |
| 5 | Backups | The bin is not included in backups. Restoring a backup empties it. |

## Design: a bin, not a "deleted" flag

A delete saves an exact copy of the removed rows (SQL column names, same IDs) to the `trash` table, then
really deletes them, in **one** `runWrite`. Balances, budgets, analysis and every other derived value
therefore never need to skip "deleted" rows, so a deleted amount can't leak into a total.

- `trash` row: `kind`, `title`, `subtitle`, `amount_minor`, `payload` (JSON), `hidden`, `created_at`,
  `expires_at` (= created + 2 days). Migration `0004_trash`.
- `payload.rows`: rows per table (`src/db/tables.ts` registry, shared with backups).
- `payload.updates`: fix-ups re-applied on restore, e.g. a goal's default account (cleared by
  `ON DELETE SET NULL` when an unused account is deleted), the transactions a deleted recurrence had
  created, account starting amounts after *Reset records only*, or `archived_at = NULL` for an archive.
- **Undo** (`restoreFromTrash`): one transaction that re-inserts the rows in parent-before-child order,
  clears optional links whose target is gone (like `SET NULL`), applies the fix-ups, re-runs the ledger
  integrity checks, and removes the bin item. It refuses, changing nothing, if:
  - a required account or category was since deleted for good,
  - a name or budget month now clashes, or
  - the result would break a ledger rule (e.g. negative savings).
- **Archive** is captured as a `hidden` item: Undo from the bar un-archives it. It isn't listed in
  the Recently deleted tab.
- **Archived tab** (owner request 2026-11-21): the screen has two tabs, *Recently deleted* and *Archived*.
  Archived lists archived accounts and categories (composed by the route from `ArchivedAccountsList` and
  `ArchivedCategoriesList`) with **Restore** only. Archived items can't be permanently deleted, so their
  records keep debts, credits, savings, transfers and budgets consistent. The Accounts and Categories tabs
  link here instead of having their own Archived sections. Archiving a category only hides it from pickers;
  its records still show and count (unlike an archived account's).
- **Empty bin** used `DELETE FROM trash` with no `WHERE`. SQLite runs that with the truncate optimization,
  which fires no change events, so the list stayed on screen until a restart. Fixed twice over:
  `deleteAllTrash` has a `WHERE`, and `runWrite` now calls `notifyDatabaseChanged()` after every commit.
- **Purge** on app open and on returning to the app (`TrashPurger`); no background jobs.
- *Reset records only* no longer restarts record IDs, so records added after a reset never collide with
  restored ones.

## Code

`src/db/schema/trash.ts`, `src/db/tables.ts`, `src/features/trash/**`, `src/providers/TrashPurger.tsx`,
`src/app/(drawer)/recently-deleted.tsx`, `UndoBar` mounted in `src/app/_layout.tsx`. Every delete
service calls `captureToTrash(tx, …)` before deleting.
