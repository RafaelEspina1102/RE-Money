@AGENTS.md

# CLAUDE.md — RE-Money

The agent notes above (`AGENTS.md`) are binding. This file adds what Claude needs on top of them: the
MoneyWallet reference model, and implementation gotchas discovered while building the app.

## Reference app: MoneyWallet

`../moneywallet/` is a GPL-3.0 Java Android expense manager used as the **behavioural reference** for
Transactions, Categories, Overview, Debts, and Savings. Read it for *how a feature should behave*;
never copy its code, strings, icons, or layouts (license + product reasons). Key files:

| Concern | MoneyWallet file |
|---|---|
| Tables and columns | `app/src/main/java/com/oriondev/moneywallet/storage/database/Schema.java` |
| Queries, derived totals, delete rules | `.../storage/database/SQLDatabase.java` |
| System categories | `.../storage/database/SystemCategory.java` |
| Overview (period cash flow) | `.../background/OverviewDataLoader.java`, `model/OverviewSetting.java` |
| Debt list behaviour | `.../ui/adapter/recycler/DebtCursorAdapter.java` |
| Savings list behaviour | `.../ui/adapter/recycler/SavingCursorAdapter.java` |
| Pay / deposit / withdraw flows | `.../ui/activity/NewEditTransactionActivity.java` |

How MoneyWallet works, in one paragraph: every money movement is a row in one `transactions` table with
a `direction` (income/expense), a required category, and optional `debt`/`saving` links. Transfers,
debt events and savings events use hidden **system categories** (`system::transfer`, `system::debt`,
`system::paid_debt`, `system::deposit`, …). Wallet balance = `start_money + Σ(±money)` over confirmed,
non-future rows. Debt "progress" = Σ of `paid_debt`/`paid_credit` rows; savings progress =
`start_money + Σ(deposit − withdraw)`. Categories have one level of parent/child nesting, a
`show_report` flag, and can't be deleted while in use. Deleting a debt or saving deletes its rows.

RE-Money keeps MoneyWallet's **behaviour** but not its storage model: we use typed transactions + signed
entries (architecture §10) instead of system categories and a direction flag. Per-feature mapping and
every deliberate difference lives in `docs/features/*.md` — read the relevant file before changing a
feature. Owner decisions in `docs/architecture.md` §2.2 win over MoneyWallet when they conflict.

## Code map (as built)

- `src/db/schema/*.ts` — Drizzle tables; `index.ts` re-exports. Migrations in `drizzle/` (generated).
- `src/db/changes.ts` — coalesced "database changed" pub/sub used by `useLiveData`.
- `src/shared/lib/` — `money.ts` (minor-unit parse/format, largest remainder), `dates.ts`, `errors.ts`.
- `src/shared/hooks/useLiveData.ts` — re-runs a service read whenever any table changes.
- `src/features/<feature>/{repositories,services,hooks,components}` — see architecture §11.
- `src/features/transactions/repositories/ledgerRepository.ts` — the only code that writes
  `transactions` + `transaction_entries`. Debts, credits and savings services call it inside their own
  transaction.
- `src/app/` — routes: `(drawer)/(tabs)/*` (5 tabs), `(drawer)/{debts,savings,recurrences,recently-deleted,settings,about,notifications}`, `(modals)/*`.
  Every screen/modal route exports `ErrorBoundary` (`src/shared/components/ErrorFallback.tsx`); the root
  layout exports the app-level one.
- `src/db/diagnostics.ts` — read-only ledger integrity checks; logged at startup in dev, and enforced
  inside backup restore.
- `src/db/snapshot.ts` + `src/features/settings/{repositories/backupRepository,services/backupService}.ts`
  — JSON / `.db` export, validation, atomic restore.
- `src/features/recurrences/**` + `src/providers/RecurrenceRunner.tsx` — recurring transactions/transfers;
  occurrences are created on app open/foreground. `src/shared/components/EntryForm.tsx` is the shared + screen.
- `src/features/exchangeRates/**` — rate cache + `rateClient.ts` (the only network code: Frankfurter, then
  ExchangeRate-API for today). `src/shared/lib/currency.ts` — exact BigInt conversion, rates × 10⁸.
- `src/features/trash/**` + `src/db/tables.ts` — Recently deleted bin: deletes save exact rows to `trash`
  first; `restoreFromTrash` re-inserts with the same IDs and re-checks integrity. `UndoBar` watches the bin.
- `src/features/settings/{repositories/resetRepository,services/resetService}.ts` + `(modals)/reset.tsx`
  — Start over: `records` (keep accounts at 0 + categories) or `everything` (fresh install).
- `src/features/notifications/**` + `src/providers/ReminderNotifier.tsx` — deadline reminders. `reminderService`
  derives them (debts, credits, running savings goals, recurrences' next date, and the backup reminder from
  `last_backup_at` + `reminder_backup_days`) against per-kind reminder days in `app_settings` (`reminder_days_*`, `reminder_phone`); `reminders_seen` drives the bell's red dot, and
  `reminder_push_log` stops phone notifications repeating. `phoneNotifications.ts` is the only `expo-notifications`
  code (local scheduling, 9:00 on the reminder day). `NotificationBell` lives in `AppHeader`; `ObligationRow` turns
  red and shakes inside the window (`src/shared/lib/reminders.ts`).
- Credit accounts: `requireCashAccount` / `insertOrdinaryTransaction` / `createCreditForSource` in
  `transactionService.ts` (the only place credits are auto-created; + screen, recurrences and
  `creditService.createCreditPurchase` all go through it). Rules in `docs/features/debts.md` → Credit accounts.
- `src/features/tutorial/**` + `(modals)/tutorial.tsx` — first-run tutorial and its topics (`content.ts` holds all text and
  examples; sample data only). Opens by itself only in an empty app (`TutorialLauncher` in Records); restart in
  Settings → Tutorial. Rules in `docs/features/tutorial.md`.
- `src/db/migrate.ts` — throws `MigrationError` (from/to version, failed tag, error ID) for the
  recovery screen in `DatabaseProvider`.
- `src/shared/hooks/useDiscardGuard.ts` — "Discard changes?" for every form; call `leave()` after save.
- `src/shared/lib/reload.ts` + `src/features/settings/components/ReloadSection.tsx` — Settings → Reload (one section or
  everything): re-runs live reads, retries that section's `ScreenErrorBoundary`, and re-runs its background job
  (runners subscribe with `onReload`). Changes no data.
- `visibleTransactionSql` / `filterConditionsSql` in `ledgerRepository.ts` — hidden records (archived accounts only)
  and the Records/Accounts filters. Any new income/expense or report query must include `visibleTransactionSql`.
- `ledgerPartsSql` in `ledgerRepository.ts` — `transactions` with debt extras (paid/received beyond the principal) split off
  as `expense`/`income`. Income/expense, budget and cash-flow reports must select `FROM ${ledgerPartsSql} t`, not
  `transactions`. Automatic categories: `src/features/debts/services/debtExtraService.ts`.
- `extrasSql` / `listExtras` in `ledgerRepository.ts` — the derived extra/interest part of each debt or card payment (one formula,
  mirrored in JS by `interestShare` in `src/shared/lib/installments.ts`). Don't recompute extras anywhere else.
- Installment plans: `installment_count` / `total_minor` on `debts` and `credits`; `src/shared/lib/installments.ts` (schedule,
  progress, `planOf`, `totalToPay`), `cleanPlan` in `validation.ts`, `src/shared/components/{InstallmentFields,InstallmentSchedule}.tsx`.
  Card payment entries with interest are re-split by `syncCreditPaymentEntries` (`src/features/credits/services/creditEntrySync.ts`):
  call it after any credit payment or plan change. Rules in `docs/features/debts.md` → Installment plans.
- CSV export: `src/features/transactions/{repositories/exportRepository,services/csvExportService}.ts`, `src/shared/lib/csv.ts`;
  `src/shared/lib/shareFile.ts` (`writeAndShare`) is shared with backups.
- `src/features/upcoming/**` — Upcoming screen (sidebar): composes recurrences (`listUpcomingOccurrences`), debts and credits; no repository.
- Records search + bulk actions: `searchRecords` (`recordsService.ts`, all months, newest 300) and `bulkDeleteTransactions` /
  `bulkUpdateTransactions` (`transactionService.ts`; one bin entry per bulk delete; edits go through `applyTransactionUpdate`,
  the same sync path as a single edit). `RecordsScreen` owns the filter, search and selection state (selection is keyed to the
  month/search/filter, so it clears without effects). Rules in `docs/features/transactions.md` → Search / Bulk actions.
- `src/features/accounts/services/netWorthService.ts` — Net worth card (bottom of the Accounts tab): composes accounts, savings,
  debts and credits totals; no repository. `/debts?tab=credit` opens the Credit tab.
- Shared records (one income/expense, several regular accounts): `splits` on `TransactionInput` / `TransactionFormValues` /
  `EntryValues`; the first entry (lowest ID, `findEntries` orders by ID) takes the rest. `RecordRow.parts` is set only for them.
  Filtered totals count only the chosen accounts' part (`sumByType`); never assume an income/expense has one entry.
  Rules in `docs/features/transactions.md` → Paid from several accounts.
- Home-screen widget (`react-native-android-widget`): `package.json` `main` is `index.ts`, which registers the widget task handler
  and setup screen, then imports `expo-router/entry` (keep it last). `src/features/widgets/**`: `widgetService` (per-widget choice in
  `app_settings` as `widget_<id>`, balances as of today), `components/BalanceWidget.tsx` (the drawn widget), `widgetTaskHandler.tsx`
  (headless: Android adds/resizes/hourly refresh), `components/WidgetSetupScreen.tsx` (Android's setup screen; own providers via
  `src/providers/DatabaseGate.tsx`, no router). `src/providers/WidgetUpdater.tsx` redraws widgets after every DB change. Rules in
  `docs/features/widget.md`.
- `scripts/make-icons.mjs` — regenerates the app icon PNGs (Lucide wallet on `#1E6FD9`).

## Gotchas

- **Drizzle's expo-sqlite `db.transaction()` is synchronous.** It runs `BEGIN`, calls your callback, then
  `COMMIT` immediately. Never pass an `async` callback or `await` inside it — writes would land after
  the commit and atomicity is lost. Inside a transaction use the sync terminators `.run()`, `.get()`,
  `.all()`. Repositories are therefore sync functions taking a `DbExecutor`.
- Wrap every financial write as `withWriteLock(async () => db.transaction((tx) => { ... }))`.
- SQLite's change hook (what `useLiveData` relies on) fires nothing for `DELETE FROM t` without `WHERE`
  (truncate optimization). `runWrite` calls `notifyDatabaseChanged()` after each commit to cover it; writes
  outside `runWrite` need a `WHERE` or a manual notify.
- Drizzle's `useLiveQuery` only watches the query's base table, so joined/aggregated reads go stale.
  Use `useLiveData(() => service.read(...), deps)` instead; it re-runs on any table change.
- Hooks/components must not import `drizzle-orm` or `@/db/client`; `@/db/changes` is allowed for hooks.
- Lucide icons are referenced by string key (`src/shared/components/AppIcon.tsx`); unknown keys fall back
  to a default icon, so stored icon names are safe across icon-set changes.
- `ON DELETE RESTRICT` is enforced row by row in SQLite, not at statement end. Bulk deletes of
  self-referencing rows (categories) must clear `parent_id` first.
- drizzle-kit drops `ON DELETE ...` from `ALTER TABLE ... ADD ... REFERENCES` (seen in 0002). Always read
  generated SQL; fix it only before the migration has shipped in any build.
- Forms close with `leave()` from `useDiscardGuard`, not `router.back()`, or the guard will prompt.
- Expo Router's vendored `usePreventRemove` passes `{ data, repeat }`. To leave after the user confirms,
  call `repeat()`. Re-dispatching `data.action` (the upstream React Navigation pattern) is blocked by the
  still-active guard and loops the prompt forever.
- Renaming a generated migration: drizzle-kit also writes an `import mNNNN from './NNNN_<random>.sql'` line in
  `drizzle/migrations.js`. Replace that line (don't add a second one) and update the tag in `meta/_journal.json`.
  tsc and lint don't check `migrations.js`; a duplicate import only fails at bundle time (EAS build 1.4.0 failed this way).
- Widget components are called as plain functions by `react-native-android-widget`: keep `"use no memo"` at the top of
  every file that defines or renders them (the React Compiler is on), never use hooks in them, and never put `null` inside a
  mapped children array (only top-level `cond ? x : null` children are filtered).
- Validate after changes: `npx tsc --noEmit`, `npm run lint`, `npx drizzle-kit check`. Before an EAS build, also run
  `npx expo export --platform android --output-dir <scratch dir>` to catch bundling errors locally.
