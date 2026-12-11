# RE-Money Architecture

> **Status:** Architecture baseline for implementation.
>
> **Source of truth for product requirements:** [`docs/Android-Budget-App.md`](./Android-Budget-App.md).
>
> **Scope of this document:** architecture only. It does not contain application code, database schema files, migrations, or UI implementation.

---

## 1. Project Overview

### 1.1 What RE-Money is

RE-Money is an offline-first Android budgeting application. It tracks accounts, income, expenses, transfers, monthly budgets, categories, debts, credits, and savings goals. Every byte of financial data lives on the device in a local SQLite database. The application does not require a backend, an API server, cloud authentication, or an internet connection for any core feature.

### 1.2 Current repository state

This document was written when the repository was greenfield. The Expo scaffold, the full Drizzle schema, generated migrations, and a first implementation of every tab and sidebar screen now exist under `src/`. Route paths written as `app/` in this document live in `src/app/`.

**Behaviour reference.** Transactions, Categories, Overview (Analysis), Debts, and Savings follow the behaviour of the open-source MoneyWallet app (`../moneywallet`). The per-feature mapping, including every deliberate difference, is in [`docs/features/`](./features/): [transactions](./features/transactions.md), [categories](./features/categories.md), [overview](./features/overview.md), [debts](./features/debts.md), [savings](./features/savings.md), [recurrences](./features/recurrences.md), [recently deleted](./features/recently-deleted.md), [tutorial](./features/tutorial.md). Where those files and this document disagree on behaviour, the feature file is newer; the ledger rules in §10 and §12 still bind both.

The requirements document contains a meta-request for a prompt that would generate this architecture. That is not an application feature and is outside the scope of this document.

### 1.3 Product scope

The application must support:

- Manual income and expense entry.
- Transfers between accounts.
- Transaction records and history.
- Expense and income analysis.
- Monthly budgets by expense category.
- Multiple accounts.
- Custom income and expense categories.
- Debt and lending management.
- Credit payment tracking.
- Savings goals, deposits, and withdrawals.
- Monthly navigation.
- Persistent local storage.
- Fully offline operation.
- Android installation, with Android 13 as the target device.

### 1.4 Architecture at a glance

```mermaid
flowchart TD
  subgraph Presentation["Presentation layer"]
    ROUTES["Expo Router routes<br/>app/"]
    UI["Feature components<br/>src/features/*/components"]
    HOOKS["Feature hooks<br/>src/features/*/hooks"]
  end

  subgraph Application["Business logic layer"]
    SERVICES["Services / use cases<br/>src/features/*/services"]
    RULES["Validators and domain rules<br/>money, dates, invariants"]
  end

  subgraph DataAccess["Data access layer"]
    REPOS["Repositories<br/>src/features/*/repositories"]
  end

  subgraph Persistence["Database persistence layer"]
    DRIZZLE["Drizzle ORM"]
    SQLITE[("SQLite<br/>re-money.db")]
    MIGRATIONS["Drizzle Kit migrations<br/>drizzle/"]
  end

  ROUTES --> UI
  UI --> HOOKS
  HOOKS --> SERVICES
  SERVICES --> RULES
  SERVICES --> REPOS
  REPOS --> DRIZZLE
  DRIZZLE --> SQLITE
  MIGRATIONS --> SQLITE
```

The diagram is a dependency diagram, not a data-flow-only diagram. Each arrow means "may import and call". Imports in the opposite direction are forbidden.

### 1.5 Guiding constraints

1. **Offline first.** No core feature may call the network. There is no server to call.
2. **Local persistence.** SQLite is the only source of truth. There is no cloud copy.
3. **Android 13.** The app targets Android 13 (API 33) and must run correctly there. Expo SDK 58 supports Android 7+; targeting Android 13 is comfortably within that range.
4. **Financial correctness over convenience.** A feature is not complete if it can leave balances, records, budgets, or analysis inconsistent.
5. **Junior-developer maintainability.** The architecture uses plain modules and small functions. It avoids generic repositories, dependency-injection containers, event sourcing, CQRS, and other abstractions that are not justified by this app's size.

---

## 2. Functional Requirements

This section summarizes the requirements and records how they are interpreted architecturally. The detailed product behaviour remains in `docs/Android-Budget-App.md`.

### 2.1 Requirement coverage

| Requirement area | Architectural interpretation |
|---|---|
| Income and expense entry | A transaction header plus one signed ledger entry against one account. Category is required and must match the transaction kind. |
| Transfers | A transaction header plus two signed ledger entries: one negative from the source account, one positive to the destination account. Transfers never count as income or expense. |
| Records and history | A monthly list of all transaction types. Ordinary transactions can be edited and deleted. Linked transactions are visible and can be opened, but are edited or deleted from their owning feature. |
| Analysis | Three modes: Expense overview, Income overview, and a separate Cash Flow view. Only ordinary income and expense appear in the income/expense donut and breakdown. |
| Monthly budgets | One limit per expense category per `YYYY-MM` period. Spent is derived from expense transactions. Categories without a limit are shown in a separate "Not budgeted" section. |
| Multiple accounts | Accounts have an opening balance, icon, name, and archive state. Current balance is always derived from ledger entries. |
| Custom categories | Income and expense categories with name, icon, and kind. Kind is immutable after creation. Used categories are archived rather than hard-deleted. |
| Debt and lending | A debt has a direction (`borrowed` or `lent`), principal, dates, note, and an optional account. An account-funded creation creates a linked ledger transaction. Outstanding is derived from payments. |
| Credit payment tracking | A credit is an existing liability with an initial owed amount. Payments are linked ledger transactions that reduce the outstanding amount. Credit creation itself does not move cash. |
| Savings goals | A goal has a target and optional target date. A non-zero initial amount requires a source account and creates a deposit transaction. Progress is derived from deposits minus withdrawals. |
| Monthly navigation | A shared period provider supplies `YYYY-MM` to Records, Analysis, and Budget. Historical periods are read from stored `local_date` and `period` values. |
| Persistent local storage | Expo SQLite with WAL journaling. The database file survives app restarts and updates. |
| Offline operation | No runtime network dependency. Export/restore is local file based. |

### 2.2 Product behaviour clarified by the project owner

The following decisions remove ambiguities in the original requirements. They are binding for implementation.

1. **Analysis separation.** Debt, lending, credit payments, savings movements, and transfers must not inflate ordinary income or expense totals. Analysis gets a separate Cash Flow view in addition to the Expense and Income views. **Exception (2026-12-03):** see decision 10.
2. **Linked record deletion.** A transaction created by a debt, credit, or savings flow is not deletable directly from Records. It must be managed from the owning feature. This keeps the linked entity and its cash movement consistent.
3. **Editing.** Ordinary income, expense, and transfer transactions support full editing. Linked transactions are edited from their owning feature.
4. **Savings initial amount.** A savings goal with a non-zero initial amount requires a source account and creates a deposit transaction.
5. **Currency.** PHP (₱) is the default currency and is configurable in Settings.
6. **Total Balance.** The Records and Analysis header shows the total of all account balances as of the end of the selected month. It includes prior months and all ledger movements.
7. **Accounts and Categories tab headers.** These tabs have no month selector, so their totals are all-time totals. "Total expenses" and "Total income" mean ordinary expenses and ordinary income only.
8. **Archived accounts (2026-11-21).** An archived account is not part of Total balance, and records that only move money on archived accounts are hidden from Records, header totals, Analysis and Budget. Nothing is deleted; debt, credit and savings progress still count them, and a record that also touches an active account stays visible. Archived accounts and categories live in Recently deleted → Archived and can only be restored, never permanently deleted (an archived category still shows and counts its records). This replaces the earlier rule that reports include archived accounts (§10.3). See `docs/features/transactions.md`.
9. **Records and Accounts filters (2026-11-21).** Records can be filtered by any mix of accounts and categories; Expense, Income and Total balance follow the filter. The Accounts total can be limited to chosen accounts. See `docs/features/transactions.md`.
10. **Debt extras (2026-12-03).** Money paid beyond what was borrowed is an expense; money received beyond what was lent is income. The split is derived from the ledger, never stored, uses the automatic categories "Debt interest" / "Lending interest", and applies to past debts too. See `docs/features/debts.md`.
11. **Shared records (2026-12-11).** One income or expense may be paid from (or into) several regular accounts: one header with the total and one category, one entry per account. The user types the total and each other account's part; the first account takes the rest. Credit accounts can't share a record. With an account filter, totals count only the chosen accounts' part. See `docs/features/transactions.md` → Paid from several accounts.

### 2.3 Explicitly out of scope for v1

The following are not part of the requirements and must not be invented without a product decision:

- Bank syncing, cloud sync, or user accounts.
- Multi-currency accounts. (Exchange rates for **recurrences only** are approved as an optional, internet-using extra and built, see [`features/recurrences.md`](./features/recurrences.md#planned-foreign-currency-recurrences-approved-2026-11-15-not-built-yet). Accounts stay single-currency.)
- Fees, penalties, or interest rate / amortization formulas for debt or credit. (Owner decisions: what is paid beyond a debt's amount is an expense/income, 2026-12-03; installment plans with a user-entered total to pay, the difference spread over the payments as interest, 2026-12-11. See [`features/debts.md`](./features/debts.md#installment-plans-owner-request-2026-12-11).)
- Credit-card purchase capture; a credit is an existing outstanding obligation.
- Split transactions across multiple categories.
- ~~Recurring transactions.~~ Added 2026-11-15 at the owner's request, following MoneyWallet: see [`features/recurrences.md`](./features/recurrences.md).
- Attachments or receipt photos.
- ~~Notifications or reminders.~~ Added 2026-11-19 at the owner's request: deadline/target-date reminders for debts, credits, savings goals and recurrences (bell + Notifications screen, red dot for new ones, optional local phone notifications via `expo-notifications`, red/shaking debt and credit cards inside the reminder window). Reminders are derived from data, never stored; only "seen" keys and a push log live in `app_settings`. Local only: no push server, token, or network. Code: `src/features/notifications/`, `src/providers/ReminderNotifier.tsx`. 2026-12-11: a **backup reminder** ("Time to back up", every 7/14/30/60/90 days after the last JSON or `.db` export, default 30, Off possible; `reminder_backup_days`, `last_backup_at` in `app_settings`). Opening the share sheet counts as a backup, since Android doesn't say whether the file was saved; a restore sets `last_backup_at` to the backup's `exportedAt`. Installment plans make debt and credit reminders follow each installment. The sidebar **Upcoming** screen lists everything due in the next 7/30/90 days (`src/features/upcoming/`).
- App lock, biometrics, or database encryption (SQLCipher is discussed as a future option).
- ~~Home-screen widgets.~~ Added 2026-12-11 at the owner's request: an Android Balance widget (Total balance or chosen accounts, + Expense button), drawn from local data only. See [`features/widget.md`](./features/widget.md).
- Analytics, telemetry, or crash reporting that requires network access.

---

## 3. Technology Stack

### 3.1 Core stack

| Technology | Version / line | Purpose |
|---|---|---|
| Expo SDK | `58.x` | Android runtime, build tooling, native module management. |
| React Native | `0.88.x` | Mobile UI runtime, pinned by Expo SDK 58. |
| React | `19.3.0` | UI library, pinned by Expo SDK 58. |
| TypeScript | `5.x`, `strict: true` | Type safety across app, services, and database. |
| Expo Router | `58.0.x` line (`~58.0.30`) | File-based routing, tabs, drawer, modals. |
| Expo SQLite | `~58.0.15` | On-device SQLite database, WAL journaling, migrations, change listeners. |
| Drizzle ORM | `^0.45.4` | Typed SQLite schema and queries. |
| Drizzle Kit | `^0.31.11` (dev) | Generates SQL migrations and snapshots. |
| Lucide React Native | `^1.68.0` | Icon set for accounts, categories, tabs, and actions. |
| Node.js | `22.13.x` or newer | Required by Expo SDK 58 tooling. |

> **Why these versions:** Expo SDK 58 pins React Native 0.88 and React 19.3.0. Expo Router's SDK-58 line is versioned alongside the SDK. `expo-sqlite` is installed through `npx expo install` so the native module matches the SDK. `drizzle-orm` and `drizzle-kit` are the current stable npm releases verified at the time of writing. Drizzle v1 is still a release candidate and must not be adopted until it is stable and verified against Expo SDK 58.

### 3.2 Additional runtime dependencies

Install these with `npx expo install` so Expo selects SDK-58-compatible versions:

| Dependency | Why it is needed |
|---|---|
| `react-native-svg` | Custom donut chart for Analysis. Avoids a chart library. |
| `@react-native-community/datetimepicker` | Date and time selection for transactions and payments. |
| `@react-navigation/drawer` | Sidebar navigation used by Expo Router's Drawer. |
| `react-native-gesture-handler` | Required by drawer and gesture interactions. |
| `react-native-reanimated` | Required by drawer animations and the app's motion. |
| `react-native-worklets` | Required by the SDK-58 Reanimated/worklet toolchain. |
| `expo-splash-screen` | Keeps the splash visible while the database initializes and migrations run. |
| `expo-file-system` | Reads and writes export/restore files. |
| `expo-sharing` | Shares an exported backup file with the device's file picker or share sheet. |
| `expo-document-picker` | Picks a backup file for restore. |

Do not add a chart library, a state-management library, or a form library for v1. The donut chart is small enough to draw with SVG, the app's state is mostly local and database-driven, and form validation is small enough to write as typed functions.

### 3.3 Development dependencies

| Dependency | Purpose |
|---|---|
| `drizzle-kit` | Generate and check migrations. |
| `babel-plugin-inline-import` | Allows Metro to bundle generated `.sql` migration files. |
| `jest-expo` | Jest preset for Expo/React Native. |
| `jest` | Unit and integration test runner. |
| `@testing-library/react-native` | Component and hook tests where useful. |
| `better-sqlite3` | In-process SQLite for integration tests of repositories and services. |
| `@types/better-sqlite3` | TypeScript types for the integration-test database. |
| `eslint` and `prettier` | Consistent code quality and formatting. |
| `typescript` | Type checking. |

> **Why `better-sqlite3` in tests:** The production app uses `expo-sqlite`, which requires a device or emulator. The Drizzle schema targets generic SQLite, so integration tests can apply the same generated SQL migrations to an in-memory `better-sqlite3` database. This gives fast, deterministic tests for financial logic without an emulator. It is a test-only dependency and is never bundled into the Android app.

### 3.4 Platform and build notes

- Expo SDK 58 uses `compileSdkVersion 37` and `targetSdkVersion 36`. Android 13 is API 33, so it is supported.
- The app requires no runtime permissions for its core features.
- Development can use Expo Go where possible. Because `expo-sqlite` and Drizzle migrations are used, a development build or `npx expo run:android` is the reliable path. The production build can be an APK or AAB installed directly on the phone.
- Internet access is needed only to install/update the app and development tools. It is not needed to use the app.

---

## 4. Architectural Principles

### 4.1 Feature-based vertical slices with horizontal layers

The codebase is organized by product feature: accounts, categories, transactions, records, analysis, budgets, debts, credits, savings, and settings. Inside each feature, code is separated by technical responsibility: components, hooks, services, repositories, and types.

```text
features/transactions/
  components/     presentation
  hooks/          presentation-to-application glue
  services/       business logic and transaction boundaries
  repositories/   database access
  validation.ts   feature-specific validation rules
  types.ts        feature-facing types
```

This gives a developer a single place to look for "everything about budgets" while preserving the rule that React components do not execute SQL and repositories do not make business decisions.

### 4.2 Dependency direction is one-way

```text
app/ routes
  -> feature components
    -> feature hooks
      -> feature services
        -> feature repositories
          -> src/db (Drizzle client + schema)
            -> SQLite
```

Allowed imports:

- A route may import a feature screen.
- A component may import hooks, shared components, and pure utilities.
- A hook may import services and query helpers.
- A service may import repositories, validators, and pure utilities.
- A repository may import the database client and schema.
- Any layer may import `src/shared` pure utilities and `src/db/schema` types where needed.

Forbidden imports:

- A component or hook importing Drizzle or executing SQL.
- A repository importing React, Expo Router, or UI code.
- A service importing React hooks or UI components.
- A feature importing another feature's components or hooks.
- `src/db` importing feature services or UI.

Cross-feature coordination happens at the **service/repository layer**, never through UI imports. For example, the debt service may call the transaction ledger repository inside one database transaction. The debt screen never imports the transaction screen.

### 4.3 Business rules live in services, not components

A component may decide how to render an error or whether to enable a button. It must not decide whether a debt payment can exceed the outstanding balance, whether a transfer is valid, or how an account balance is calculated. Those rules belong in services and pure domain functions so they can be tested without a device.

### 4.4 Balances are derived, never stored as a second source of truth

There is no `current_balance` column on accounts, no `spent` column on budgets, and no `outstanding` column on debts. Each of these values is calculated from ledger entries or linked transactions when read. This is the single most important rule in the architecture.

**Why:** Stored balances drift. A deleted transaction, an edited amount, a failed partial update, or a bug in one screen can leave a stored balance permanently wrong. A derived balance is self-correcting: if the ledger is correct, every total is correct. It also removes the need for "undo" logic when a transaction is edited or deleted.

The performance cost is small for a personal budgeting app. The relevant tables are indexed by period, account, and linked entity. If a future dataset becomes very large, a cached read model can be added with a rebuild command, but it must remain a cache and never become the source of truth.

### 4.5 Money is stored as integer minor units

All monetary columns are integers named `*_minor`. PHP amounts are stored in centavos. Floating-point values are never used for storage or arithmetic.

**Why:** `0.1 + 0.2 !== 0.3` in JavaScript. A budgeting app that accumulates floating-point error will eventually show a wrong balance or a budget that is off by one cent. Integers avoid this entirely.

### 4.6 All multi-row financial writes are atomic

Creating a transaction and its entries, creating a debt and its funding transaction, paying a debt, depositing into savings, and restoring a backup all happen inside one SQLite transaction. If any step fails, nothing is written.

**Why:** A transaction header without entries would be invisible to balances but visible in records. A debt without its funding entry would show money owed but no cash received. Atomic writes make these intermediate states impossible.

### 4.7 Local dates and periods are denormalized at write time

Each transaction stores `occurred_at` (UTC epoch milliseconds), `local_date` (`YYYY-MM-DD`), and `period` (`YYYY-MM`). The local date and period are computed once from the device's local timezone when the transaction is created or its date is edited.

**Why:** Monthly grouping must be stable. If the app recomputed the month from a UTC timestamp every time, a transaction made late at night could move between months after a timezone change or a daylight-saving transition. Storing the intended local date makes records, budgets, and analysis deterministic.

### 4.8 Reference data is archived, not destroyed

Accounts and categories that are referenced by transactions or budgets are archived. They disappear from creation pickers but remain visible in historical records. Hard deletion is allowed only when there are no references.

**Why:** Deleting a category would either orphan historical transactions or silently change history. Archiving preserves the ledger and the meaning of past records.

### 4.9 Predictable, explicit error handling

Repositories translate SQLite errors into typed application errors. Services validate and throw typed errors. Hooks catch them and present user-facing messages. Errors are never swallowed, and a failed financial operation never leaves a partial write behind.

### 4.10 Minimal, justified abstractions

The following are deliberately **not** used in v1:

- Generic `BaseRepository` classes or repository interfaces with one implementation.
- Dependency-injection containers.
- Redux, Zustand, MobX, or similar global stores.
- React Query or SWR.
- CQRS, event sourcing, or a command bus.
- ORM entity classes separate from Drizzle's inferred types.
- A separate "domain layer" of entity classes that mirror database rows.

The app is small enough for plain modules. Adding these abstractions would make a junior developer's job harder without solving a real problem in this codebase.

### 4.11 Live database queries instead of manual cache invalidation

Drizzle's Expo SQLite integration provides a live-query hook that re-runs a query when the underlying tables change. Screens use live queries for lists, summaries, and details. Mutations call a service, the database commits, and the relevant queries re-run automatically.

**Why:** This avoids a hand-written cache layer and avoids the classic bug where a screen shows stale data after an edit. If a particular query does not update as expected, the fallback is a small `useFocusEffect` refresh, not a global store.

### 4.12 Accessibility is part of correctness

Financial information must not rely on red/green alone. Expense and income rows use a sign (`−`/`+`), a label, and an icon in addition to color. Touch targets meet Android's minimum size. Amounts and percentages have screen-reader labels. This matters for color-blind users and for anyone using TalkBack.

---

## 5. System Architecture

### 5.1 Layer responsibilities

| Layer | Location | Responsibility | Must not do |
|---|---|---|---|
| Presentation | `app/`, `src/features/*/components`, `src/features/*/hooks` | Render screens, capture input, show validation errors, navigate, format display values. | Execute SQL, import Drizzle, make financial decisions, mutate tables directly. |
| Business logic | `src/features/*/services`, `validation.ts`, `src/shared/lib` | Validate commands, enforce financial rules, coordinate repositories, open database transactions, compute derived financial values. | Import React or UI components. |
| Data access | `src/features/*/repositories` | Insert/update/delete rows and run typed queries. Accept a database executor so they can participate in a service-owned transaction. | Decide whether an operation is allowed; render; own UI state. |
| Persistence | `src/db/`, `drizzle/` | Own the SQLite connection, schema, PRAGMAs, migrations, seeds, and low-level error translation. | Import feature services or components. |

### 5.2 Dependency diagram

```mermaid
flowchart LR
  subgraph P["Presentation"]
    A["app/ routes"]
    C["feature components"]
    H["feature hooks"]
  end

  subgraph B["Business logic"]
    S["feature services"]
    V["validators + money/date rules"]
  end

  subgraph D["Data access"]
    R["feature repositories"]
  end

  subgraph DB["Persistence"]
    DR["Drizzle client + schema"]
    SQ[("SQLite")]
    MG["generated migrations"]
  end

  A --> C
  C --> H
  H --> S
  S --> V
  S --> R
  R --> DR
  DR --> SQ
  MG --> SQ
```

### 5.3 Runtime request flow

A typical write from the UI:

1. A screen calls a mutation hook, for example `useCreateTransaction`.
2. The hook calls `createTransaction(input)` in the transactions service.
3. The service validates the command using pure validators: amount, account, category, transaction type, date.
4. The service opens `db.transaction(async (tx) => ...)`.
5. The service calls repositories, passing `tx`, to insert the transaction header and entries.
6. The transaction commits.
7. Live queries watching `transactions` and `transaction_entries` re-run.
8. Records, account balances, analysis, and budgets all update because they are derived.

No screen updates account balances, budgets, or analysis. They update themselves.

### 5.4 Database client and initialization

A single module, `src/db/client.ts`, owns the database connection:

- Opens `re-money.db` with `expo-sqlite`.
- Creates the Drizzle client with the full schema.
- Exposes `db` and a small `withWriteLock` helper that serializes writes.
- Exposes `initializeDatabase()` which:
  1. Sets `PRAGMA journal_mode = WAL`.
  2. Sets `PRAGMA foreign_keys = ON`.
  3. Sets `PRAGMA busy_timeout = 5000`.
  4. Runs Drizzle migrations.
  5. Ensures default settings exist (PHP, device locale, system theme, Monday as first day, onboarding flag).
- Uses a module-level initialization promise so React Strict Mode or Fast Refresh cannot run initialization twice.

**Why a singleton:** Opening multiple SQLite connections to the same file in one app is unnecessary. A single connection plus WAL is simpler to reason about and avoids lock contention.

**Why a write lock:** Expo SQLite's async API allows multiple writes to be in flight. A tiny promise-chain lock ensures that two user actions cannot interleave their `BEGIN`/`COMMIT` sequences. This is not a general transaction manager; it is a safety belt around a single-user app.

### 5.5 Application providers

The root layout composes a small number of providers:

| Provider | Responsibility |
|---|---|
| `DatabaseProvider` | Exposes the initialized Drizzle client, readiness state, and initialization error. |
| `SettingsProvider` | Loads `app_settings` into memory and exposes currency, locale, theme, and first day of week. |
| `PeriodProvider` | Holds the selected `YYYY-MM` for Records, Analysis, and Budget. |

Provider order: `DatabaseProvider` → `SettingsProvider` → `PeriodProvider` → router content.

**Why context and not a global store:** The app has three cross-cutting values. Context is sufficient and keeps the dependency graph obvious.

### 5.6 Read strategy

Screens use live queries scoped to the selected period:

- Records list and period summary.
- Analysis category breakdown and cash-flow summary.
- Budget overview for the period.
- Accounts list with derived balances.
- Categories list with usage counts.
- Debt, credit, and savings lists.

Live query keys are descriptive, but the important pattern is that each query includes the period or entity ID it depends on. Sidebar screens such as Debt and Savings are not month-scoped.

### 5.7 Write strategy

All writes follow the same pattern:

1. Presentation validates input for immediate field feedback.
2. Service performs authoritative validation.
3. Service opens a database transaction.
4. Repositories write inside the transaction.
5. Any error rolls the transaction back and propagates a typed error.
6. The UI shows a failure message or a success confirmation.

There are no optimistic financial writes. Awaiting the commit is cheap on a local database and avoids showing a balance that has not been persisted.

### 5.8 No backend

There is no API client, HTTP layer, token store, or authentication context. The only external files are user-initiated export/restore files chosen through the Android file picker.

---

## 6. Application Navigation

### 6.1 Route tree

```mermaid
flowchart TD
  ROOT["app/_layout.tsx<br/>database init + providers"]
  INDEX["app/index.tsx<br/>redirect to Records"]
  DRAWER["app/(drawer)/_layout.tsx<br/>sidebar"]
  TABS["app/(drawer)/(tabs)/_layout.tsx<br/>bottom tabs + FAB"]
  RECORDS["Records"]
  ANALYSIS["Analysis"]
  BUDGET["Budget"]
  ACCOUNTS["Accounts"]
  CATEGORIES["Categories"]
  DEBT["Debt / Credit"]
  SAVINGS["Savings<br/>Running / Completed"]
  SETTINGS["Settings"]
  MODALS["app/(modals)/<br/>transaction and forms"]

  ROOT --> INDEX
  ROOT --> DRAWER
  ROOT --> MODALS
  DRAWER --> TABS
  DRAWER --> DEBT
  DRAWER --> SAVINGS
  DRAWER --> SETTINGS
  TABS --> RECORDS
  TABS --> ANALYSIS
  TABS --> BUDGET
  TABS --> ACCOUNTS
  TABS --> CATEGORIES
```

### 6.2 Root layout

`app/_layout.tsx` is the composition root:

- Keeps the splash screen visible while `initializeDatabase()` runs.
- Renders a recovery screen if initialization or migration fails.
- Provides database, settings, and period context.
- Renders a root stack containing the drawer group, the tab group, and modal group.
- Installs a root error boundary.

The root layout does not contain business logic. It wires the app together.

### 6.3 Sidebar (drawer)

The drawer is the default navigation container. It provides:

- Debt
- Savings
- Settings

The drawer's own header is disabled so that every screen can use the shared `AppHeader`. This keeps the header identical across tabs and sidebar screens.

The drawer can be opened from the hamburger button in `AppHeader`. It should close after a destination is selected. The drawer content is a simple list; it does not need a custom animation or a second navigation layer.

### 6.4 Bottom tabs

The bottom tab bar contains, in order:

1. Records
2. Analysis
3. Budget
4. Accounts
5. Categories

Each tab uses a Lucide icon and a label. The tab bar is custom-rendered so the floating action button can sit above it without being clipped.

### 6.5 Floating action button

The `+` button is a circular action button positioned above the bottom tab bar, centered. It is visible on all five tabs and not on modal or drawer-only screens.

It opens the transaction creation modal (`/(modals)/transaction`). The transaction modal is full-screen because it contains the type tabs, account/category selectors, notes, calculator keypad, and date/time picker.

**Why a custom tab bar:** The requirement explicitly wants the button consistently visible above the footer tab. A custom tab bar keeps the button part of the navigation shell instead of duplicating it on every screen.

### 6.6 Modal routes

| Route | Purpose | Presentation |
|---|---|---|
| `/(modals)/transaction` | Create or edit an ordinary transaction. | Full-screen modal. |
| `/(modals)/account` | Create or edit an account. | Transparent modal / floating card. |
| `/(modals)/category` | Create or edit a category. | Transparent modal / floating card. |
| `/(modals)/debt` | Create or edit a debt. | Floating card. |
| `/(modals)/payment` | Pay a debt, collect a debt, or pay a credit. | Floating card. |
| `/(modals)/credit` | Create or edit a credit. | Floating card. |
| `/(modals)/savings-goal` | Create or edit a savings goal. | Floating card. |
| `/(modals)/savings-transfer` | Deposit to or withdraw from a savings goal. | Floating card. |
| `/(modals)/tutorial` | First-run tutorial, or one topic of it. | Full-screen modal. |

Modals receive route parameters such as `id`, `mode`, and `type`. They do not receive database rows through navigation parameters. They load data through feature hooks and services.

### 6.7 Shared header

`src/shared/components/AppHeader.tsx` is the reusable header:

- Left: hamburger menu button (opens the drawer).
- Center or left-aligned: "RE-Money".
- Optional right action area for screen-specific actions.
- Respects Android status bar insets.

Every top-level screen renders `AppHeader`. The Records and Analysis tabs additionally render a `PeriodSummaryHeader` below it. Budget renders a `BudgetHeader`. Accounts and Categories render an `AccountsSummaryHeader`/`CategoriesSummaryHeader`.

**Why a shared component:** The requirement says the main header must be reusable. A single component prevents spacing, title, and menu behaviour from drifting between screens.

### 6.8 Period navigation

`PeriodProvider` holds:

- `period`: a `YYYY-MM` string.
- `setPeriod(period)`.
- `goToNextMonth()` and `goToPreviousMonth()`.
- `periodStart` and `periodEnd` local dates.

Records, Analysis, and Budget consume the same period. This is a deliberate improvement over independent month state: if the user moves to June in Records and then taps Analysis, they see June, not the current month. The requirement says Records and Analysis share a header; sharing the period makes that header behaviour consistent.

The transaction modal does not use the period provider. Its date defaults to "now" and can be changed independently.

### 6.9 Empty and first-run states

On a fresh install, there are no accounts and no categories. The tutorial opens first ([`features/tutorial.md`](./features/tutorial.md)). After it, screens show guided empty states:

- Records: "Add your first account and category to start recording."
- Accounts: "Add an account."
- Categories: "Add an income or expense category."
- Budget: "Add an expense category first."
- Debt, Savings: their respective add actions.

The FAB can open the transaction modal even when prerequisites are missing, but the modal explains what is missing and links to the relevant creation modal. This avoids hidden seed data and keeps the user's financial database empty until they choose to use it.

### 6.10 Back behaviour

- Android hardware back closes the top modal first.
- Back from a sidebar screen returns to the previously selected tab.
- Back from a tab returns to Records if the user is on another tab and presses back at the tab root, matching standard Android behaviour.
- A modal with unsaved changes asks for confirmation before closing.

---

## 7. Folder Structure

### 7.1 Proposed tree

```text
RE-Money/
├── app/
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── +not-found.tsx
│   ├── (drawer)/
│   │   ├── _layout.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx
│   │   │   ├── records.tsx
│   │   │   ├── analysis.tsx
│   │   │   ├── budget.tsx
│   │   │   ├── accounts.tsx
│   │   │   └── categories.tsx
│   │   ├── debt/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx
│   │   │   └── credit.tsx
│   │   ├── savings/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx
│   │   │   └── completed.tsx
│   │   └── settings.tsx
│   └── (modals)/
│       ├── _layout.tsx
│       ├── transaction.tsx
│       ├── account.tsx
│       ├── category.tsx
│       ├── debt.tsx
│       ├── payment.tsx
│       ├── credit.tsx
│       ├── savings-goal.tsx
│       └── savings-transfer.tsx
├── src/
│   ├── db/
│   │   ├── client.ts
│   │   ├── migrate.ts
│   │   ├── seed.ts
│   │   └── schema/
│   │       ├── index.ts
│   │       ├── accounts.ts
│   │       ├── categories.ts
│   │       ├── transactions.ts
│   │       ├── entries.ts
│   │       ├── budgets.ts
│   │       ├── debts.ts
│   │       ├── credits.ts
│   │       ├── savings.ts
│   │       ├── settings.ts
│   │       └── relations.ts
│   ├── features/
│   │   ├── accounts/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── repositories/
│   │   │   ├── services/
│   │   │   ├── types.ts
│   │   │   └── validation.ts
│   │   ├── categories/
│   │   ├── transactions/
│   │   ├── records/
│   │   ├── analysis/
│   │   ├── budgets/
│   │   ├── debts/
│   │   ├── credits/
│   │   ├── savings/
│   │   └── settings/
│   ├── shared/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── lib/
│   │   │   ├── money.ts
│   │   │   ├── dates.ts
│   │   │   ├── errors.ts
│   │   │   ├── ids.ts
│   │   │   └── result.ts
│   │   ├── theme/
│   │   └── types/
│   └── providers/
│       ├── DatabaseProvider.tsx
│       ├── SettingsProvider.tsx
│       └── PeriodProvider.tsx
├── drizzle/                      generated SQL migrations and snapshots
├── tests/
│   ├── integration/
│   ├── e2e/
│   └── helpers/
├── assets/
├── docs/
│   ├── Android-Budget-App.md
│   └── architecture.md
├── app.json
├── package.json
├── tsconfig.json
├── babel.config.js
├── metro.config.js
├── drizzle.config.ts
├── jest.config.js
├── eslint.config.js
└── .prettierrc
```

### 7.2 Folder responsibilities

| Folder | Purpose | Belongs here | Does not belong here | Layer |
|---|---|---|---|---|
| `app/` | Expo Router routes. Thin screens that compose feature UI. | Route files, layouts, route params, navigation wiring. | SQL, Drizzle imports, business rules, large components. | Presentation |
| `app/(drawer)/` | Sidebar destinations and the nested tabs. | Debt, Savings, Settings, tab group. | Feature logic. | Presentation |
| `app/(modals)/` | Modal route entry points. | Transaction form, account/category/debt/credit/savings forms. | Database code. | Presentation |
| `src/features/*/components/` | Feature-specific UI. | Lists, rows, cards, charts, feature pickers. | Cross-feature UI, SQL, direct database access. | Presentation |
| `src/features/*/hooks/` | Feature query and mutation hooks. | Live queries, calling services, local UI state, error state. | SQL, business rules. | Presentation/Application glue |
| `src/features/*/services/` | Use cases and business rules. | Validation, transaction boundaries, cross-repository coordination, derived calculations. | React, navigation, UI. | Business logic |
| `src/features/*/repositories/` | Typed database operations. | Queries, inserts, updates, deletes, aggregations. | Business decisions, UI, navigation. | Data access |
| `src/features/*/validation.ts` | Pure validation for feature commands and forms. | Amount rules, name rules, date rules, type-specific rules. | Database calls. | Business logic |
| `src/features/*/types.ts` | Feature-facing types. | Input commands, view models, repository result types. | Database schema declarations. | Shared types |
| `src/db/` | Persistence ownership. | SQLite client, Drizzle schema, migrations, seed, PRAGMAs. | Feature services, React components. | Persistence |
| `src/db/schema/` | Drizzle table and relation declarations. | Tables, columns, constraints, indexes, relations. | Queries, business logic. | Persistence |
| `src/providers/` | App-wide composition. | Database, settings, and period contexts. | Feature-specific state. | Composition root |
| `src/shared/components/` | Reusable generic UI. | AppHeader, MonthSwitcher, ProgressBar, MoneyText, EmptyState, ConfirmDialog, PaymentForm. | Feature-specific business logic. | Presentation |
| `src/shared/hooks/` | Generic reusable hooks. | Debounced values, keyboard helpers, theme hooks. | Feature workflows. | Presentation |
| `src/shared/lib/` | Framework-agnostic utilities. | Money parsing/formatting, local date/period helpers, error types, ID generation. | React, SQLite, Drizzle, navigation. | Utility |
| `src/shared/theme/` | Design tokens. | Colors, spacing, typography, radii, elevation. | Feature-specific styles. | Presentation |
| `drizzle/` | Generated migrations and snapshots. | `drizzle-kit generate` output. | Hand-edited applied migrations. | Persistence |
| `tests/integration/` | Database-backed service and repository tests. | Temporary SQLite setup, migration application, fixtures. | Production code. | Test |
| `tests/e2e/` | Device/emulator flow tests. | Maestro flows or equivalent. | Unit tests. | Test |
| `docs/` | Product and architecture documentation. | Requirements, architecture, ADRs. | Build output. | Documentation |

### 7.3 Import rules to enforce in review

- `app/` files should be short; if a route file grows beyond composition, move the content into `src/features`.
- No file under `src/features/*/components` or `src/features/*/hooks` may import `drizzle-orm` or `src/db/client`.
- No file under `src/features/*/repositories` may import React or Expo Router.
- No file under `src/features/*/services` may import React.
- No feature may import another feature's `components` or `hooks`.
- Cross-feature coordination goes through a service or a shared repository function that accepts a transaction executor.

These rules can be enforced later with ESLint `no-restricted-imports` rules.

---

## 8. Database Schema

### 8.1 Conventions

| Convention | Rule |
|---|---|
| Table and column names | `snake_case`. Drizzle TypeScript properties use `camelCase` and map explicitly to column names. |
| Primary keys | `integer primary key autoincrement` for local entities. |
| Money | Integer columns ending in `_minor`. PHP centavos by default. |
| Timestamps | Integer UTC epoch milliseconds: `created_at`, `updated_at`, `occurred_at`, `archived_at`. |
| Local dates | Text `YYYY-MM-DD`: `local_date`, `start_date`, `due_date`, `opened_on`. |
| Periods | Text `YYYY-MM`: `period`. |
| Booleans | Integer `0`/`1` via Drizzle's boolean mode where a boolean is needed. The schema primarily uses `archived_at` instead. |
| Nullability | Columns are `NOT NULL` unless the field is genuinely optional. |
| Archive | `archived_at IS NULL` means active. Archive is preferred over deletion for referenced rows. |
| Enums | Stored as `TEXT` with `CHECK` constraints for database-level safety. TypeScript union types mirror the checks. |

### 8.2 Tables

#### 8.2.1 `accounts`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `name` | TEXT | no | — | User-visible account name. |
| `icon` | TEXT | no | `'wallet'` | Lucide icon name. |
| `opening_balance_minor` | INTEGER | no | `0` | Starting balance in minor units. |
| `opened_on` | TEXT | no | current local date | `YYYY-MM-DD`. Used for historical balance calculations. |
| `sort_order` | INTEGER | no | `0` | Display order. |
| `archived_at` | INTEGER | yes | `NULL` | Epoch ms when archived. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints and indexes:

- Primary key on `id`.
- Partial unique index on `lower(name)` where `archived_at IS NULL`, so two active accounts cannot share a name case-insensitively.
- Index on `(archived_at, sort_order)`.

Relationships:

- One account has many `transaction_entries`.
- One account may be referenced by many `debts` as an optional funding account.

**Why no `current_balance_minor`:** Account balance is derived. See section 10.3.

#### 8.2.2 `categories`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `name` | TEXT | no | — | User-visible category name. |
| `kind` | TEXT | no | — | `'income'` or `'expense'`. |
| `icon` | TEXT | no | `'tag'` | Lucide icon name. |
| `color` | TEXT | no | `'#607D8B'` | Hex colour for icon badge and chart slice. |
| `parent_id` | INTEGER | yes | `NULL` | Optional parent (MoneyWallet-style, one level). Same kind; parent must itself be top-level. |
| `show_in_reports` | INTEGER (bool) | no | `1` | `0` hides the category from Analysis charts only (MoneyWallet `show_report`). |
| `sort_order` | INTEGER | no | `0` | Display order within its kind. |
| `archived_at` | INTEGER | yes | `NULL` | Epoch ms when archived. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints and indexes:

- Primary key on `id`.
- `CHECK (kind IN ('income', 'expense'))`.
- Partial unique index on `(kind, lower(name))` where `archived_at IS NULL`.
- Index on `(kind, archived_at, sort_order)`.
- `parent_id` → `categories.id` `ON DELETE RESTRICT`; index on `(parent_id)`. Same-kind and one-level rules are enforced in the category service.

Relationships:

- One category has many `transactions` (ordinary income/expense only).
- One category has many `budgets` (expense categories only).

**Why kind is immutable:** Changing a category from expense to income would change the meaning of every historical transaction and budget linked to it. If a user needs a different kind, they create a new category and archive the old one.

#### 8.2.3 `transactions`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `type` | TEXT | no | — | One of the ten event types in section 10.4. |
| `amount_minor` | INTEGER | no | — | Positive gross amount. Direction is determined by type and entries. |
| `occurred_at` | INTEGER | no | — | Epoch ms, UTC. |
| `local_date` | TEXT | no | — | `YYYY-MM-DD` in the device's local timezone at write time. |
| `period` | TEXT | no | — | `YYYY-MM` derived from `local_date`. |
| `category_id` | INTEGER | yes | `NULL` | Required for `income` and `expense`; null otherwise. |
| `debt_id` | INTEGER | yes | `NULL` | Required for debt event types; null otherwise. |
| `credit_id` | INTEGER | yes | `NULL` | Required for `credit_payment`; null otherwise. |
| `savings_goal_id` | INTEGER | yes | `NULL` | Required for savings event types; null otherwise. |
| `note` | TEXT | yes | `NULL` | Optional user note. |
| `idempotency_key` | TEXT | yes | `NULL` | Unique when present; prevents duplicate submissions. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Event type values:

```text
income
expense
transfer
debt_borrow
debt_lend
debt_repay
debt_collect
credit_payment
savings_deposit
savings_withdraw
```

Constraints:

- Primary key on `id`.
- `CHECK (type IN (...))`.
- `CHECK (amount_minor > 0)`.
- `CHECK` that an income or expense has a category and a non-income/expense transaction does not.
- `CHECK` that debt event types have `debt_id` and other types do not.
- `CHECK` that `credit_payment` has `credit_id` and other types do not.
- `CHECK` that savings event types have `savings_goal_id` and other types do not.
- Foreign keys:
  - `category_id` → `categories.id` `ON DELETE RESTRICT`.
  - `debt_id` → `debts.id` `ON DELETE RESTRICT`.
  - `credit_id` → `credits.id` `ON DELETE RESTRICT`.
  - `savings_goal_id` → `savings_goals.id` `ON DELETE RESTRICT`.
- Unique index on `idempotency_key` where `idempotency_key IS NOT NULL`.

Indexes:

- `(period, occurred_at DESC)` for monthly lists.
- `(type, period)` for analysis and summaries.
- `(category_id, period)` for budget spent and category analysis.
- `(debt_id)`, `(credit_id)`, `(savings_goal_id)` for detail and outstanding calculations.
- `(occurred_at)` for date-range queries.

**Why a header plus entries:** The header holds the event's meaning (type, category, linked entity, note, date). The entries hold only the cash effect on accounts. This makes transfers, debt funding, and savings movements share one ledger model while keeping analysis simple.

**Why `period` is stored:** It makes monthly queries indexable and stable. It is recomputed whenever `occurred_at` or `local_date` changes.

#### 8.2.4 `transaction_entries`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `transaction_id` | INTEGER | no | — | Foreign key to `transactions.id`. |
| `account_id` | INTEGER | no | — | Foreign key to `accounts.id`. |
| `amount_minor` | INTEGER | no | — | Signed: positive increases the account, negative decreases it. |
| `created_at` | INTEGER | no | now | Epoch ms. |

Constraints:

- Primary key on `id`.
- `CHECK (amount_minor <> 0)`.
- `transaction_id` → `transactions.id` `ON DELETE CASCADE`.
- `account_id` → `accounts.id` `ON DELETE RESTRICT`.

Indexes:

- `(transaction_id)`.
- `(account_id, created_at)`.

**Why signed entries:** A single signed number answers "how much did this account move?" without a second debit/credit column. Positive means money entered the account; negative means it left. This is easy to sum and easy for a junior developer to read.

**Why no uniqueness on `(transaction_id, account_id)`:** It leaves room for future split entries or a transfer that records a fee line. The service layer enforces the expected entry shape for each event type.

#### 8.2.5 `budgets`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `category_id` | INTEGER | no | — | Expense category. |
| `period` | TEXT | no | — | `YYYY-MM`. |
| `limit_minor` | INTEGER | no | — | Budget limit in minor units. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints:

- Primary key on `id`.
- `CHECK (limit_minor >= 0)`.
- Unique index on `(category_id, period)`.
- `category_id` → `categories.id` `ON DELETE RESTRICT`.
- The referenced category must have `kind = 'expense'`. SQLite cannot enforce a cross-table check declaratively, so this is enforced in the budget service and covered by tests.

Indexes:

- `(period)`.
- Unique `(category_id, period)`.

**Why one row per category per month:** It is the simplest model for "set a budget for all expense categories". The unique constraint prevents two conflicting limits for the same category and month.

#### 8.2.6 `debts`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `direction` | TEXT | no | — | `'borrowed'` (you owe) or `'lent'` (you are owed). |
| `name` | TEXT | no | — | Person, institution, or description. |
| `icon` | TEXT | no | `'handshake'` | Lucide icon name. |
| `principal_minor` | INTEGER | no | — | Original amount. |
| `start_date` | TEXT | no | — | `YYYY-MM-DD`. |
| `due_date` | TEXT | yes | `NULL` | Optional expiration date. |
| `account_id` | INTEGER | yes | `NULL` | Optional account affected at creation. |
| `note` | TEXT | yes | `NULL` | Optional note. |
| `archived_at` | INTEGER | yes | `NULL` | Archive instead of destroying history. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints:

- Primary key on `id`.
- `CHECK (direction IN ('borrowed', 'lent'))`.
- `CHECK (principal_minor > 0)`.
- `account_id` → `accounts.id` `ON DELETE SET NULL`.

Indexes:

- `(direction, archived_at)`.
- `(account_id)`.

Relationships:

- One debt has many linked transactions: `debt_borrow` and `debt_repay` for borrowed debts; `debt_lend` and `debt_collect` for lent debts.
- The optional account is the account affected at creation. It is not a payment source; every payment chooses its own account.

**Why store `principal_minor` if there is a funding transaction:** A debt may be created without an account. In that case there is no funding transaction. The principal is always the authoritative original amount; when a funding transaction exists, the service keeps its amount in sync with the principal.

#### 8.2.7 `credits`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `name` | TEXT | no | — | Credit card or credit name. |
| `initial_owed_minor` | INTEGER | no | — | Amount owed when the credit was recorded. |
| `due_date` | TEXT | yes | `NULL` | Optional expiration/due date. |
| `note` | TEXT | yes | `NULL` | Optional note. |
| `archived_at` | INTEGER | yes | `NULL` | Archive instead of destroying history. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints:

- Primary key on `id`.
- `CHECK (initial_owed_minor > 0)`.

Indexes:

- `(archived_at)`.

Relationships:

- One credit has many `credit_payment` transactions.

**Why credit creation does not create a transaction:** The requirement describes recording an amount to be paid, not capturing a purchase at the moment of card use. Creating a liability is not a cash movement. Payments are the cash movements and are recorded as transactions.

#### 8.2.8 `savings_goals`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | INTEGER | no | autoincrement | Primary key. |
| `name` | TEXT | no | — | Goal name. |
| `icon` | TEXT | no | `'piggy-bank'` | Lucide icon name. |
| `target_minor` | INTEGER | no | — | Target amount. |
| `account_id` | INTEGER | yes | `NULL` | Default account pre-filled in deposit/withdraw (MoneyWallet `saving_wallet`). `ON DELETE SET NULL`. Every movement still picks its own account. |
| `start_date` | TEXT | no | — | `YYYY-MM-DD`. |
| `due_date` | TEXT | yes | `NULL` | Optional target date. |
| `completed_at` | INTEGER | yes | `NULL` | Set when the user closes the goal with "Withdraw everything" (MoneyWallet `complete`). A user action, not a cached total. |
| `note` | TEXT | yes | `NULL` | Optional note. |
| `archived_at` | INTEGER | yes | `NULL` | Archive instead of destroying history. |
| `created_at` | INTEGER | no | now | Epoch ms. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Constraints:

- Primary key on `id`.
- `CHECK (target_minor > 0)`.

Indexes:

- `(archived_at)`.

Relationships:

- One savings goal has many `savings_deposit` and `savings_withdraw` transactions.

**Why there is no `initial_minor` column:** The initial amount is represented by an actual `savings_deposit` transaction. This keeps one source of truth for progress and makes the initial amount editable through the same deposit flow as later deposits. If the initial amount is zero, no transaction is created.

#### 8.2.9 `app_settings`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `key` | TEXT | no | — | Primary key. |
| `value` | TEXT | no | — | Stored as text; JSON-encoded for complex values. |
| `updated_at` | INTEGER | no | now | Epoch ms. |

Known keys:

| Key | Default | Meaning |
|---|---|---|
| `currency_code` | `'PHP'` | ISO currency code. |
| `currency_symbol` | `'₱'` | Display symbol. |
| `currency_exponent` | `'2'` | Number of decimal places. PHP uses 2. |
| `locale` | device locale | Number and date formatting locale. |
| `theme` | `'system'` | `'system'`, `'light'`, or `'dark'`. |
| `first_day_of_week` | `'1'` | `1` = Monday, `0` = Sunday. |
| `onboarding_complete` | `'false'` | `'true'` once the first-run tutorial was finished or skipped (`features/tutorial.md`). |
| `tutorial_topics_done` | not set | Tutorial topics read to the end (comma-separated IDs). |
| `export_format_version` | `'1'` | Backup JSON format version. |

**Why key-value:** Settings are small, optional, and likely to grow. A key-value table avoids a schema migration for each new preference and keeps defaults easy to add.

### 8.3 Required SQLite PRAGMAs

Set these immediately after opening the database, before migrations and before any query:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

- **WAL** improves read/write concurrency and crash resilience. The database remains a normal SQLite file.
- **Foreign keys** must be enabled per connection; SQLite defaults to off. Without this, `ON DELETE RESTRICT` and `ON DELETE CASCADE` do not work.
- **Busy timeout** makes brief lock contention wait instead of failing immediately.

> **Transaction caveat:** `PRAGMA foreign_keys` is a no-op inside a transaction. Set it before starting any transaction. `withExclusiveTransactionAsync` opens a new connection and does not inherit the pragma; use Drizzle's normal transaction on the main connection with foreign keys enabled. This is another reason the architecture uses one connection and a small write lock.

### 8.4 Migration strategy with Drizzle Kit

#### 8.4.1 Configuration

`drizzle.config.ts` declares:

- `dialect: 'sqlite'`
- `driver: 'expo'`
- `schema: './src/db/schema/index.ts'`
- `out: './drizzle'`

The Drizzle schema is the source of truth. Migrations are generated, reviewed, committed, and applied at runtime.

#### 8.4.2 Build integration

- `metro.config.js` adds `sql` to `config.resolver.sourceExts` so generated `.sql` files can be bundled.
- `babel.config.js` adds `babel-plugin-inline-import` for `.sql` files so migrations are embedded in the JavaScript bundle.

**Why this is needed:** A production Android app cannot read the repository's `drizzle/` folder at runtime. The SQL must be bundled as JavaScript assets. The inline-import plugin and Metro source extension make that work.

#### 8.4.3 Commands

| Command | Purpose |
|---|---|
| `npm run db:generate` | `drizzle-kit generate` — creates a new SQL migration and snapshot from schema changes. |
| `npm run db:check` | `drizzle-kit check` — validates migration consistency. |
| `npm run db:studio` | Optional local inspection. Not part of the app. |

`drizzle-kit push` is **not** used for this app. It bypasses the committed migration history and is unsuitable for a distributed mobile app where users upgrade from older installed versions.

#### 8.4.4 Runtime application

`src/db/migrate.ts` imports the generated migrations bundle and calls Drizzle's Expo SQLite `migrate()` with the singleton database client. The root layout awaits this before rendering any screen.

Order of operations at startup:

1. Open the database file.
2. Set WAL, foreign keys, and busy timeout.
3. Run pending migrations inside Drizzle's migration runner.
4. Ensure default settings rows exist.
5. Mark the database ready.
6. Hide the splash screen and render the app.

**Why migrations run at startup:** A user may update the app at any time. The installed database could be several versions old. Running the committed migrations on launch guarantees the schema matches the code before any feature reads or writes.

#### 8.4.5 Migration rules

1. Generated migrations are append-only. Never edit a migration that may have run on a user's device.
2. Every schema change gets its own migration and snapshot.
3. Destructive changes require an explicit backup/export recommendation and a tested data-preserving strategy.
4. Migration SQL is reviewed like application code. Drizzle Kit generates it; the developer remains responsible for correctness.
5. The generated `drizzle/` folder is committed.
6. Tests apply all migrations from an empty database and from a fixture representing the previous released schema.
7. A failed migration must not silently delete data. The app shows a recovery screen and offers export/retry.

#### 8.4.6 Migration testing

Integration tests use `better-sqlite3` and Drizzle's Better SQLite migrator with the same generated SQL files. Two scenarios are required:

- **Fresh install:** all migrations apply to an empty database; the expected tables, indexes, and constraints exist.
- **Upgrade:** a fixture database at the previous schema version is migrated; existing rows survive and new columns/tables are correct.

### 8.5 Seeding

The app does **not** seed financial data such as accounts or categories. A fresh install starts empty. This avoids inventing user data and keeps the first balance meaningful.

`src/db/seed.ts` only ensures default settings exist:

- Currency: PHP, symbol ₱, exponent 2.
- Locale: device locale if available.
- Theme: system.
- First day of week: Monday.
- Onboarding flag: false.
- Export format version: 1.

Insert defaults with an upsert that does not overwrite user changes.

---

## 9. Entity Relationships

### 9.1 ER diagram

```mermaid
erDiagram
  ACCOUNTS ||--o{ TRANSACTION_ENTRIES : "receives entries"
  TRANSACTIONS ||--|{ TRANSACTION_ENTRIES : "contains"
  CATEGORIES ||--o{ TRANSACTIONS : "classifies ordinary events"
  CATEGORIES ||--o{ BUDGETS : "has monthly limits"
  DEBTS ||--o{ TRANSACTIONS : "funds and payments"
  CREDITS ||--o{ TRANSACTIONS : "payments"
  SAVINGS_GOALS ||--o{ TRANSACTIONS : "deposits and withdrawals"
  ACCOUNTS ||--o{ DEBTS : "optional funding account"
```

### 9.2 Relationship notes

- **Accounts ↔ Entries:** An account has many entries. An entry belongs to exactly one account. Deleting an account is restricted while entries exist.
- **Transactions ↔ Entries:** A transaction has at least one entry for every cash-moving event. A debt created without an account has no entry and no transaction. Entries cascade when a transaction is deleted.
- **Categories ↔ Transactions:** Only `income` and `expense` transactions have a category. The category kind must match the transaction type. A category with transactions cannot be hard-deleted.
- **Categories ↔ Budgets:** Only expense categories can have budgets. A category with budgets cannot be hard-deleted.
- **Debts ↔ Transactions:** A debt has at most one funding transaction (`debt_borrow` or `debt_lend`) and zero or more payment transactions (`debt_repay` or `debt_collect`). A debt with transactions is archived or explicitly deleted with its history from the debt feature.
- **Credits ↔ Transactions:** A credit has zero or more `credit_payment` transactions. It has no creation transaction.
- **Savings goals ↔ Transactions:** A goal has zero or more deposits and withdrawals. The initial amount is a deposit transaction when non-zero.
- **Accounts ↔ Debts:** The optional debt account is a convenience link that records which account was affected at creation. It is not a payment source.

### 9.3 Cardinality summary

| Relationship | Cardinality | Delete behaviour |
|---|---|---|
| Account → Entries | 1 : N | Restrict account deletion; archive instead. |
| Transaction → Entries | 1 : N | Cascade entries when a transaction is deleted. |
| Category → Transactions | 1 : N | Restrict category deletion; archive instead. |
| Category → Budgets | 1 : N | Restrict category deletion; archive instead. |
| Debt → Transactions | 1 : N | Restrict debt deletion; archive or explicit delete-with-history. |
| Credit → Transactions | 1 : N | Restrict credit deletion; archive or explicit delete-with-history. |
| Savings goal → Transactions | 1 : N | Restrict goal deletion; archive or explicit delete-with-history. |
| Account → Debts | 1 : N | Set null if an unreferenced account is hard-deleted. |

---

## 10. Financial and Ledger Logic

This is the core of the architecture. Every other section depends on the rules here.

### 10.1 The ledger model

Every event that moves money between real accounts creates:

1. One row in `transactions` describing why the money moved.
2. One or two rows in `transaction_entries` describing where it moved.

Entries are signed:

- **Positive** means the account's balance increases.
- **Negative** means the account's balance decreases.
- The magnitude is always the transaction amount, except in a transfer where the same amount appears once negative and once positive, and in a shared income/expense where each account's entry holds its part.

This is a **single-entry line ledger per account**, not a full double-entry accounting system. There are no system equity/income/expense accounts and no requirement that all entries in a transaction sum to zero. Income and expense have an external counterparty, so they usually have one real-account entry; a shared record (§2.2 #11) has one entry per account, adding up to the amount.

**Why not full double-entry:** Full double-entry would require virtual system accounts for income, expense, equity, liabilities, and receivables, plus balancing rules and reports that a junior developer must learn. It is correct for a general ledger, but it adds ceremony without improving the product's required answers: "How much is in this account?", "How much did I spend this month?", "How much do I still owe?" The derived single-entry model answers those directly and can be upgraded later if a strict accounting export is ever needed.

### 10.2 Entry sign convention

| Situation | Entry sign |
|---|---|
| Money enters an account | `+amount_minor` |
| Money leaves an account | `-amount_minor` |
| Transfer source | `-amount_minor` |
| Transfer destination | `+amount_minor` |

The transaction header always stores a positive `amount_minor`. The type and entries determine direction. This avoids double negatives and keeps the header easy to display.

### 10.3 Derived account balance

There is no stored balance. The balance of an account is:

```text
balance(account, asOfDate) =
  opening_balance_minor
  + COALESCE(SUM(entries.amount_minor), 0)
```

with the following filters:

- Entries belong to the account.
- The entry's transaction has `local_date <= asOfDate`.
- The account's `opened_on <= asOfDate`.

For the current balance, `asOfDate` is today's local date. For a historical month, it is the last day of that month.

**Archived accounts:** Archiving does not remove entries, so every account's own balance (including the archived one's) stays derivable. By owner decision §2.2 #8 (2026-11-21), Total balance sums only active regular accounts, and records whose entries are all on archived accounts are hidden from Records, totals, Analysis and Budget. Archived accounts are also hidden from pickers.

**Why opening balance is included from `opened_on`:** If a user browses a month before the account existed, the opening balance must not appear. `opened_on` makes the historical calculation correct.

### 10.4 Event matrix

Every event below is created atomically. "Account entry" means one or two rows in `transaction_entries`.

| Event | `transactions.type` | Linked entity | Account entries | What is derived |
|---|---|---|---|---|
| Income | `income` | Category (`kind = income`) | `+A` to chosen account (shared: `+part` to each regular account, Σ = A) | Income analysis, cash-flow inflow, records. |
| Expense | `expense` | Category (`kind = expense`) | `-A` from chosen account (shared: `-part` from each regular account, Σ = A) | Expense analysis, budget spent, cash-flow outflow, records. |
| Transfer | `transfer` | None | `-A` from source, `+A` to destination | Account balances, records, cash-flow internal movement. No income/expense. |
| Borrowing | `debt_borrow` | Debt (`direction = borrowed`), optional account | `+A` to account if account chosen; no entry if not | Account balance, debt payable `+A`, cash-flow inflow, records. |
| Lending | `debt_lend` | Debt (`direction = lent`), optional account | `-A` from account if account chosen; no entry if not | Account balance, debt receivable `+A`, cash-flow outflow, records. |
| Debt repayment | `debt_repay` | Debt (`direction = borrowed`) | `-A` from chosen account | Account balance, payable `-A`, cash-flow outflow, records. |
| Debt collection | `debt_collect` | Debt (`direction = lent`) | `+A` to chosen account | Account balance, receivable `-A`, cash-flow inflow, records. |
| Credit payment | `credit_payment` | Credit | `-A` from chosen account | Account balance, credit owed `-A`, cash-flow outflow, records. |
| Savings deposit | `savings_deposit` | Savings goal | `-A` from chosen account | Account balance, savings progress `+A`, cash-flow outflow, records. |
| Savings withdrawal | `savings_withdraw` | Savings goal | `+A` to chosen account | Account balance, savings progress `-A`, cash-flow inflow, records. |

### 10.5 Per-event database changes

#### 10.5.1 Income

1. Validate amount, account, and category.
2. Insert one `transactions` row with `type = 'income'`, `category_id`, `amount_minor = A`, date fields.
3. Insert one entry: account `+A`.
4. Commit.

Effects: account balance `+A`; income analysis `+A`; cash-flow inflow `+A`; records show a green `+` row. Budgets are unaffected.

#### 10.5.2 Expense

1. Validate amount, account, and expense category.
2. Insert one `transactions` row with `type = 'expense'`, `category_id`, `amount_minor = A`, date fields.
3. Insert one entry: account `-A`.
4. Commit.

Effects: account balance `-A`; expense analysis `+A`; budget spent for that category `+A`; cash-flow outflow `-A`; records show a red `−` row.

#### 10.5.3 Transfer

1. Validate amount, distinct source and destination accounts, both active.
2. Insert one `transactions` row with `type = 'transfer'`, `amount_minor = A`, date fields.
3. Insert two entries: source `-A`, destination `+A`.
4. Commit.

Effects: total of all account balances is unchanged; source `-A`; destination `+A`; no income or expense; cash-flow view labels it as an internal transfer. A transfer cannot be the same account.

#### 10.5.4 Borrowing

Two cases:

**With an account:**

1. Insert the debt row with `direction = 'borrowed'`, `principal_minor = A`, optional dates/note, `account_id`.
2. Insert one `transactions` row with `type = 'debt_borrow'`, `debt_id`, `amount_minor = A`.
3. Insert one entry: chosen account `+A`.
4. Commit.

**Without an account:**

1. Insert only the debt row.
2. Commit.

Effects: with an account, the account balance increases by `A` and a linked record appears. Without an account, the debt exists but no cash movement is recorded. In both cases, outstanding payable is `A` minus later repayments. Borrowing is **not income**.

#### 10.5.5 Lending

**With an account:**

1. Insert the debt row with `direction = 'lent'`, `principal_minor = A`, optional dates/note, `account_id`.
2. Insert one `transactions` row with `type = 'debt_lend'`, `debt_id`, `amount_minor = A`.
3. Insert one entry: chosen account `-A`.
4. Commit.

**Without an account:** insert only the debt row.

Effects: with an account, the account balance decreases by `A` and a linked record appears. Lending is **not an expense**; it creates a receivable. Outstanding receivable is `A` minus later collections.

#### 10.5.6 Debt repayment

1. Validate the debt is borrowed, the payment is positive, and the account is active. Paying more than the outstanding amount is allowed (owner decision 2026-11-16).
2. Insert one `transactions` row with `type = 'debt_repay'`, `debt_id`, `amount_minor = payment`.
3. Insert one entry: chosen account `-payment`.
4. Commit.

Effects: account balance decreases; payable decreases; cash-flow outflow; records show a linked repayment. It is **not an expense** and does not affect budgets, except for the part beyond the principal, which reports count as an expense (2026-12-03, §10.6.5).

#### 10.5.7 Debt collection

1. Validate the debt is lent, the collection is positive, and the account is active. Collecting more than the outstanding amount is allowed (owner decision 2026-11-16).
2. Insert one `transactions` row with `type = 'debt_collect'`, `debt_id`, `amount_minor = collection`.
3. Insert one entry: chosen account `+collection`.
4. Commit.

Effects: account balance increases; receivable decreases; cash-flow inflow; records show a linked collection. It is **not income**, except for the part beyond the principal, which reports count as income (2026-12-03, §10.6.5).

#### 10.5.8 Credit payment

1. Validate the credit, payment amount, active account, and `payment <= outstanding`.
2. Insert one `transactions` row with `type = 'credit_payment'`, `credit_id`, `amount_minor = payment`.
3. Insert one entry: chosen account `-payment`.
4. Commit.

Effects: account balance decreases; credit owed decreases; cash-flow outflow; records show a linked payment. It is **not an expense** and does not affect budgets.

#### 10.5.9 Savings deposit

1. Validate the goal, amount, active account, and that the goal is not archived.
2. Insert one `transactions` row with `type = 'savings_deposit'`, `savings_goal_id`, `amount_minor = deposit`.
3. Insert one entry: chosen account `-deposit`.
4. Commit.

Effects: account balance decreases; savings progress increases; cash-flow outflow; records show a linked deposit. It is **not an expense**.

#### 10.5.10 Savings withdrawal

1. Validate the goal, amount, active account, and `withdrawal <= progress`.
2. Insert one `transactions` row with `type = 'savings_withdraw'`, `savings_goal_id`, `amount_minor = withdrawal`.
3. Insert one entry: chosen account `+withdrawal`.
4. Commit.

Effects: account balance increases; savings progress decreases; cash-flow inflow; records show a linked withdrawal. It is **not income**.

#### 10.5.11 Savings goal creation with initial amount

1. Validate name, target, initial amount, and account when `initial > 0`.
2. Insert the savings goal.
3. If `initial > 0`, insert a `savings_deposit` transaction and an entry of `-initial` against the chosen account.
4. Commit.

This is one atomic operation. If the account entry fails, the goal is not created. A goal with `initial = 0` creates no transaction.

### 10.6 Derived financial values

#### 10.6.1 Account balance

See section 10.3.

#### 10.6.2 Monthly income and expense

```text
monthly_income(period) =
  SUM(amount_minor) FROM transactions
  WHERE type = 'income' AND period = :period

monthly_expense(period) =
  SUM(amount_minor) FROM transactions
  WHERE type = 'expense' AND period = :period
```

Transfers, debt events, credit payments, and savings events are excluded by the type filter. Here and in §10.6.4, §10.6.8 and §10.6.9, "transactions" means `ledgerPartsSql`: the same rows with each debt extra (§10.6.5) split off as an `income`/`expense` part.

#### 10.6.3 Total balance at end of month

```text
total_balance(period) =
  SUM(balance(account, lastDayOf(period)))
  for every account with opened_on <= lastDayOf(period)
```

Archived accounts are included because their ledger history still represents money that existed. The result is the spendable account balance as of the end of the selected month.

**Not included:** savings progress, outstanding debts, outstanding credits, and receivables. Those are separate views. A future "net worth" metric could combine them, but it is not the requirement's Total Balance.

#### 10.6.4 Budget spent

```text
budget_spent(category, period) =
  SUM(amount_minor) FROM transactions
  WHERE type = 'expense'
    AND category_id = :category
    AND period = :period
```

Deleted or edited expense transactions change this automatically because nothing is cached.

#### 10.6.5 Debt outstanding

```text
borrowed_outstanding(debt) =
  principal_minor
  - SUM(amount_minor) FROM transactions
    WHERE type = 'debt_repay' AND debt_id = :debt

lent_outstanding(debt) =
  principal_minor
  - SUM(amount_minor) FROM transactions
    WHERE type = 'debt_collect' AND debt_id = :debt
```

Outstanding is shown as `max(…, 0)`; anything paid beyond the principal is an overpayment (allowed for debts since 2026-11-16, not for credits) and counts as expense (borrowed) or income (lent) since 2026-12-03. Per payment, oldest first: `extra = min(amount, running_paid − principal)` when positive. If the funding transaction exists, its amount equals the principal by service invariant. If no funding transaction exists, the principal still drives the calculation.

#### 10.6.6 Credit outstanding

```text
credit_outstanding(credit) =
  initial_owed_minor
  - SUM(amount_minor) FROM transactions
    WHERE type = 'credit_payment' AND credit_id = :credit
```

#### 10.6.7 Savings progress and completion

```text
savings_progress(goal) =
  SUM(
    CASE
      WHEN type = 'savings_deposit' THEN amount_minor
      WHEN type = 'savings_withdraw' THEN -amount_minor
    END
  )
  FROM transactions
  WHERE savings_goal_id = :goal
```

A goal is **completed** when `savings_progress >= target_minor` **or** `completed_at IS NOT NULL`. Reaching the target is derived; if a later withdrawal drops an open goal below target, it returns to the Running tab. `completed_at` is set only by the MoneyWallet-style "Withdraw everything" action, which withdraws the full progress and closes the goal so it stays in Completed even though its progress is now zero. Closed goals accept no deposits. See [`features/savings.md`](./features/savings.md).

#### 10.6.8 Category analysis

For the Expense or Income mode:

```text
breakdown(period, kind) =
  GROUP BY category_id:
    SUM(amount_minor)
  FROM transactions
  WHERE type = kind AND period = :period
```

Percentage:

```text
percentage(category) = category_amount / total_amount * 100
```

Percentages are computed from integer minor units and rounded for display. Use the largest-remainder method so displayed percentages sum to 100% even when rounding. Zero-total periods show an empty state, not a division by zero.

#### 10.6.9 Cash-flow view

The Cash Flow view is separate from the income/expense donut. It groups all non-transfer movements and lists transfers separately:

| Direction | Types |
|---|---|
| Cash inflow | `income`, `debt_borrow`, `debt_collect`, `savings_withdraw` |
| Cash outflow | `expense`, `debt_lend`, `debt_repay`, `credit_payment`, `savings_deposit` |
| Internal | `transfer` |

The view explains that borrowing is not income, repayment is not expense, and savings deposits/withdrawals are movements of existing money. A net cash-flow number may be shown, but it must be labelled as cash movement, not profit.

### 10.7 Why transfers do not affect income or expense

A transfer moves money between two accounts owned by the user. No money enters or leaves the user's total account balance. The analysis and budget queries filter by `type`, so a transfer is never counted as either. The cash-flow view lists it as internal.

If a transfer incorrectly counted as both an expense and an income, every transfer would inflate both sides of the analysis and make monthly totals meaningless. The type filter is the single guard against this.

### 10.8 Editing transactions

#### 10.8.1 Ordinary income, expense, and transfer

Full editing is supported. The service:

1. Loads the existing transaction and entries.
2. Rejects the edit if the transaction is linked to a debt, credit, or savings goal.
3. Validates the new input (type remains immutable).
4. Opens a database transaction.
5. Updates the header fields.
6. Deletes the existing entries and inserts the new entries.
7. Recomputes `local_date` and `period` if the date changed.
8. Commits.

Effects are automatic:

- Account balances change because entries changed.
- Budget spent changes because the expense amount/category/period changed.
- Analysis changes because the transaction changed.
- Records reflect the new values.

**Why replace entries instead of patching them:** A transfer may change both accounts, and an income/expense may change its account. Replacing the entry set inside one transaction is simpler and less error-prone than conditional updates.

#### 10.8.2 Linked transactions

Linked transactions are edited from their owning feature:

- Debt funding amount edits update the debt principal and the funding transaction together.
- Debt payment edits update the transaction; outstanding is derived.
- Credit payment edits update the transaction; outstanding is derived.
- Savings deposit/withdrawal edits update the transaction; progress is derived.
- A savings goal's initial deposit is editable as a deposit from the goal detail.

The owning feature's service opens one database transaction covering both the linked entity and the ledger transaction. Records shows the updated values automatically.

Changing the linked account after creation is intentionally restricted in v1 for debt and credit. If the user needs a different funding account, they delete/recreate the record. This avoids complex entry rewrites while the record has payments.

#### 10.8.3 Type changes

Changing a transaction's type in place is forbidden. A type change alters the ledger shape and meaning. The user deletes the old transaction and creates a new one. For linked records, the owning feature handles recreation.

### 10.9 Deleting transactions

#### 10.9.1 Ordinary transactions

Deleting an ordinary transaction:

1. Confirms the impact with the user.
2. Deletes the header.
3. Cascades the entries.
4. Commits.

Because all affected values are derived, no other writes are needed. The account balance, budget spent, and analysis update immediately.

#### 10.9.2 Linked transactions

Linked transactions are not deletable from Records. The detail card shows an "Edit in Debt", "Edit in Credit", or "Edit in Savings" action.

From the owning feature:

- Deleting a debt payment, collection, or credit payment deletes the linked transaction and recalculates the derived outstanding.
- Deleting a savings deposit or withdrawal deletes the linked transaction and recalculates progress.
- Deleting a debt/credit/goal with history is a destructive operation available only in the owning feature. It deletes the parent and all linked transactions atomically, with a clear confirmation. Account balances are restored because entries are cascade-deleted.
- Archiving is the safer default. A hard delete is allowed only when there is no linked history.

**Why block deletion from Records:** A user could delete the transaction that funded a debt while leaving the debt in place. The debt would then show an amount owed with no corresponding cash movement. Blocking the action and routing it to the owner keeps the two representations consistent.

### 10.10 Atomicity rules

Every operation in this table is one SQLite transaction:

| Operation | Writes |
|---|---|
| Create income/expense | 1 header + 1 entry |
| Create transfer | 1 header + 2 entries |
| Create debt with account | 1 debt + 1 header + 1 entry |
| Create debt without account | 1 debt |
| Create savings goal with initial | 1 goal + 1 header + 1 entry |
| Create savings goal with zero initial | 1 goal |
| Record debt/credit/savings payment | 1 header + 1 entry |
| Edit ordinary transaction | 1 header update + delete/reinsert entries |
| Edit linked transaction | linked entity update + header update + entry update |
| Delete ordinary transaction | 1 header delete + cascade entries |
| Delete linked parent with history | parent delete + linked transaction deletes + cascade entries |
| Copy budgets | multiple budget upserts |
| Restore backup | all imported rows |
| Apply migration | DDL |

If any statement throws, the transaction rolls back. The UI receives an error and no partial state is visible.

### 10.11 Consistency invariants

These invariants must hold after every committed operation. They are enforced by a combination of service validation, database constraints, and tests.

1. Every `income`/`expense` transaction has one category of the matching kind and at least one entry: entries are on different accounts, each with the type's sign, and add up to ±`amount_minor`. More than one entry (a shared record, §2.2 #11) only on regular accounts.
2. Every `transfer` has exactly two entries, one negative and one positive, for two different accounts, summing to zero.
3. Every `debt_borrow`, `debt_lend`, `debt_repay`, and `debt_collect` has the correct debt ID and direction.
4. Every `credit_payment` has a credit ID.
5. Every `savings_deposit` and `savings_withdraw` has a savings goal ID.
6. ~~A debt payment/collection never exceeds the outstanding amount.~~ Superseded 2026-11-16: debts may be overpaid.
7. A credit payment never exceeds the outstanding amount.
8. A savings withdrawal never exceeds progress.
9. A transfer's source and destination are different active accounts.
10. A budget references an expense category.
11. `period` equals the first seven characters of `local_date`.
12. `amount_minor` is a positive integer in the header.
13. Entry amounts are non-zero integers.
14. An account balance is derived, never stored.
15. A transaction's linked entity type matches its event type.
16. A savings goal's initial deposit exists as a transaction if the initial amount was non-zero.

A development-only diagnostic can run these checks against the database and log violations. It must never auto-delete or auto-repair data.

### 10.12 Ambiguities in the original requirements

The following were ambiguous and are resolved by the decisions in section 2.2:

| Ambiguity | Resolution |
|---|---|
| Debt/savings should "show in Analysis" but are not income/expense. | They appear in the separate Cash Flow view, not in income/expense totals. |
| "Total Balance" could mean cumulative income minus expense or account cash. | It means the sum of account balances at the end of the selected month. |
| Savings initial amount could be a number with no account movement. | It requires a source account and creates a deposit transaction. |
| Deleting a record created by a debt/savings flow could leave the parent inconsistent. | Deletion is blocked in Records; the owning feature manages it. |
| Credit could be a credit-card account or a liability record. | It is a liability record with an initial owed amount; purchases are out of scope. |
| Accounts/Categories headers have no month selector. | Their totals are all-time. |
| Budget "Total spent" could include unbudgeted categories. | It shows spending in budgeted categories; unbudgeted categories have their own section and subtotal. |

---

## 11. Feature Architecture

### 11.1 Common feature pattern

Every feature follows the same structure:

```text
feature/
  components/      feature UI
  hooks/           query/mutation hooks
  repositories/    database operations
  services/        use cases and rules
  validation.ts    pure input validation
  types.ts         input/output types
```

Services are plain functions, not classes. Repositories are plain objects or functions, not abstract interfaces. A repository function accepts a `db` or transaction executor so it can participate in a service-owned transaction.

### 11.2 Accounts

| Aspect | Design |
|---|---|
| Main screens | Accounts tab; Add/Edit account floating card; Delete confirmation. |
| Reusable components | `AccountsSummaryHeader`, `AccountRow`, `AccountForm`, `AccountIconPicker`, `ArchiveAccountDialog`, `MoneyText`. |
| Hooks | `useAccounts`, `useAccountBalances`, `useAccountsSummary`, `useCreateAccount`, `useUpdateAccount`, `useDeleteOrArchiveAccount`. |
| Services | `createAccount`, `updateAccount`, `deleteOrArchiveAccount`, `getAccountBalances`, `getAccountsSummary`. |
| Repositories | `accountRepository` (CRUD, list, archive), `entryRepository`/shared ledger query for balances. |
| Tables | `accounts`, `transaction_entries`, `transactions`. |
| Business rules | Name required and unique among active accounts; order set by the user in Arrange mode (`sort_order`, also used by pickers); the add form pre-fills `Untitled` and an opening balance of `0`; opening balance integer; new accounts start active; delete only if no entries, otherwise archive; archived accounts stay in historical balances but are hidden from pickers; opening balance stays editable after transactions exist (owner decision 2026-11-15) and every derived balance from `opened_on` updates; a negative balance is allowed but flagged in the Accounts list and in forms. |
| Dependencies | Transactions feature's ledger queries for balances; no dependency on UI. |

The Accounts header shows:

- Total of all account balances (all-time, as of today).
- Total ordinary expenses (all-time).
- Total ordinary income (all-time).

Archived accounts are shown in a separate collapsed "Archived" section or with an archived badge. They are not offered in transaction pickers.

### 11.3 Categories

| Aspect | Design |
|---|---|
| Main screens | Categories tab; Add/Edit category floating card; delete confirmation. |
| Reusable components | `CategoriesSummaryHeader`, `CategorySection`, `CategoryRow`, `CategoryForm`, `CategoryIconPicker`, `ArchiveCategoryDialog`. |
| Hooks | `useCategories`, `useCategoryUsage`, `useCategoriesSummary`, `useCreateCategory`, `useUpdateCategory`, `useDeleteOrArchiveCategory`. |
| Services | `createCategory`, `updateCategory`, `deleteOrArchiveCategory`, `getCategoriesSummary`. |
| Repositories | `categoryRepository`, plus transaction/budget usage queries. |
| Tables | `categories`, `transactions`, `budgets`. |
| Business rules | Name required and unique within kind among active categories; kind immutable; optional one-level parent of the same kind (MoneyWallet); income categories appear first, then expense, children under their parent; only top-level expense categories can be budgeted and their spent includes children; delete only if unused and childless, otherwise archive; archived categories remain on historical rows. See [`features/categories.md`](./features/categories.md). |
| Dependencies | Transactions and budgets for usage checks. |

The header uses the same all-time total expense/income summary as Accounts. The add-category card has a kind toggle (income/expense), name, and icon.

### 11.4 Transactions

| Aspect | Design |
|---|---|
| Main screens | New/Edit transaction modal; transaction detail floating card. |
| Reusable components | `TransactionTypeTabs`, `AccountPicker`, `CategoryPicker`, `AmountKeypad`, `DateTimeField`, `NoteField`, `SaveCancelBar`, `TransactionDetailCard`, `DeleteTransactionDialog`, `LinkedRecordNotice`. |
| Hooks | `useCreateTransaction`, `useUpdateTransaction`, `useDeleteTransaction`, `useTransaction`, `useTransactionFormOptions`. |
| Services | `createTransaction`, `updateTransaction`, `deleteTransaction`, `getTransactionDetail`, `validateTransaction`. |
| Repositories | `transactionRepository` (header CRUD), `entryRepository` (entry insert/delete), shared account/category validation queries. |
| Tables | `transactions`, `transaction_entries`, `accounts`, `categories`. |
| Business rules | Amount required and positive; account required and active; category required and kind-matched for income/expense; transfer needs two distinct active accounts; date defaults to now and can be changed; type immutable on edit; linked transactions are not edited/deleted here; recurring not supported; split categories not supported. |
| Dependencies | Accounts and categories features; linked records are created by debts, credits, and savings services, not by this feature's ordinary flow. |

Transaction form layout follows the requirement:

1. Top bar: cancel (X) on the left, save (✓) on the right.
2. Centered type selector: Income | Expense | Transfer.
3. Account and category selectors. Transfer shows From and To instead.
4. Optional note.
5. Calculator/amount keypad.
6. Date and time, changeable.
7. Save is disabled until the required amount (and other required fields) are valid.

The calculator is a custom keypad, not a third-party calculator. It builds a decimal string and converts it to minor units on save. This avoids floating-point input bugs and avoids an extra dependency.

#### 11.4.1 Transaction creation interactions

| Target | Interaction |
|---|---|
| Accounts | The service validates the selected account and inserts signed entries. Balances update by derivation. |
| Categories | The service validates kind and active state. Category analysis updates by derivation. |
| Budgets | No direct write. Budget spent is a derived query over expense transactions. |
| Debts | Debt creation/payment flows create their own linked transactions. The ordinary transaction service does not write debt state. |
| Credits | Credit payment flow creates its own linked transaction. |
| Savings | Savings deposit/withdrawal flow creates its own linked transaction. |
| Records | Records reads all transaction types. It does not write. |
| Analysis | Analysis reads ordinary types or all types depending on mode. It does not write. |

This table is the reason the architecture does not need cross-feature update cascades. The ledger is the shared source of truth, and every read model derives from it.

### 11.5 Records

| Aspect | Design |
|---|---|
| Main screen | Records tab. |
| Reusable components | `PeriodSummaryHeader`, `MonthSwitcher`, `RecordsList`, `RecordRow`, `RecordDetailCard`, `EmptyRecordsState`. |
| Hooks | `useRecords(period)`, `usePeriodSummary(period)`. |
| Services | `getRecords`, `getPeriodSummary`. These are read-only services or repository queries. |
| Repositories | `recordsRepository` with period list and summary queries; joins accounts and categories for display. |
| Tables | `transactions`, `transaction_entries`, `accounts`, `categories`. |
| Business rules | Show all transaction types; ordinary expense amounts red with `−`, ordinary income green with `+`, transfers neutral with an arrow icon, linked events labelled by type; linked records open a detail card but do not offer direct edit/delete; deletion of ordinary records updates everything by derivation. |
| Dependencies | Accounts, categories, transactions. |

Records row content: category and account on the left, amount on the right. For transfers, show "From → To". For debt/savings/credit, show the linked entity name and a neutral badge. Tapping a row opens the floating detail card.

The period summary shows monthly expense, monthly income, and total balance at the end of the month.

### 11.6 Analysis

| Aspect | Design |
|---|---|
| Main screen | Analysis tab. |
| Reusable components | `AnalysisModeSelector`, `DonutChart`, `ChartLegend`, `AnalysisBreakdownList`, `CashFlowSummary`, `EmptyAnalysisState`. |
| Hooks | `useAnalysis(period, mode)`. |
| Services | `getCategoryBreakdown(period, kind)`, `getCashFlowSummary(period)`. |
| Repositories | `analysisRepository` with grouped category and grouped type queries. |
| Tables | `transactions`, `categories`. |
| Business rules | Expense and Income modes include only their respective ordinary types; categories with zero are omitted; percentages are computed from minor units with largest-remainder rounding; Cash Flow mode includes all non-transfer cash movements and lists transfers separately; no debt/savings/credit event is counted as ordinary income or expense. |
| Dependencies | Categories and transactions. |

Analysis is RE-Money's version of MoneyWallet's Overview: subcategories roll into their parent, categories with `show_in_reports = 0` are excluded, and every mode ends with a 6-month income/expense/net trend. Tapping a category opens its own 6-month trend. Details: [`features/overview.md`](./features/overview.md).

The donut chart is drawn with `react-native-svg`. Each slice uses the category's stored colour. The legend shows category icon, name, amount, and percentage. The breakdown list below repeats the values in a readable table.

### 11.7 Budget

| Aspect | Design |
|---|---|
| Main screen | Budget tab. |
| Reusable components | `BudgetHeader`, `BudgetRow`, `ProgressBar`, `BudgetedSection`, `UnbudgetedSection`, `SetBudgetModal`, `CopyBudgetModal`, `EmptyBudgetState`. |
| Hooks | `useBudgetOverview(period)`, `useSetBudget`, `useCopyBudgets`, `useDeleteBudget`. |
| Services | `getBudgetOverview`, `setBudget`, `deleteBudget`, `copyBudgetsFromPeriod`. |
| Repositories | `budgetRepository`, plus expense aggregation queries. |
| Tables | `budgets`, `categories`, `transactions`. |
| Business rules | Only expense categories can be budgeted; one limit per category per period; spent is derived from expense transactions; each budgeted row shows name, limit, spent, remaining, and a progress bar; budgeted categories are listed first; unbudgeted expense categories are listed separately; total budget is the sum of limits; total spent is the sum of spending in budgeted categories; copy from any past period, merging into the target after confirmation; no carryover. |
| Dependencies | Categories, transactions. |

The copy flow:

1. User picks a source month from a list of months that have budgets.
2. The service loads source budgets.
3. The target month is the currently selected period.
4. If the target already has budgets, the user confirms overwrite/merge.
5. The service upserts budgets in one transaction.
6. Live queries refresh.

### 11.8 Debts

| Aspect | Design |
|---|---|
| Main screens | Debt tab; Add/Edit debt card; Debt detail; Payment card. |
| Reusable components | `DebtSummaryHeader`, `DebtRow`, `DebtForm`, `PaymentForm`, `PaymentHistory`, `OutstandingBadge`, `DeleteDebtDialog`. |
| Hooks | `useDebts`, `useDebtDetail`, `useCreateDebt`, `useUpdateDebt`, `useRecordDebtPayment`, `useArchiveDebt`, `useDeleteDebtWithHistory`. |
| Services | `createDebt`, `updateDebt`, `recordDebtPayment`, `archiveDebt`, `deleteDebtWithHistory`, `getDebtOutstanding`. |
| Repositories | `debtRepository`, shared ledger/transaction repository for funding and payment transactions. |
| Tables | `debts`, `transactions`, `transaction_entries`, `accounts`. |
| Business rules | Direction required; name and amount required; amount positive; optional account creates a funding transaction; no account means no funding transaction; repayments only for borrowed debts; collections only for lent debts; payment amount may exceed outstanding (owner decision 2026-11-16); partial payments allowed; linked transactions are blocked from Records; deleting a debt with history is destructive and owner-only; principal may be edited below the amount already paid (shown as overpaid). |
| Dependencies | Accounts, transactions (ledger), records (display). |

The Debt tab header shows total borrowed outstanding (payable) and total lent outstanding (receivable). Each debt row shows name, original amount, remaining amount, a progress bar, optional due date ("Due"/"Overdue"), and a Pay/Collect button; archived debts are listed in a separate section, as in MoneyWallet. See [`features/debts.md`](./features/debts.md).

### 11.9 Credits

| Aspect | Design |
|---|---|
| Main screens | Credit tab inside Debt; Add/Edit credit card; Payment card; Payment history. |
| Reusable components | `CreditRow`, `CreditForm`, `PaymentForm`, `PaymentHistory`, `OutstandingBadge`, `DeleteCreditDialog`. |
| Hooks | `useCredits`, `useCreditDetail`, `useCreateCredit`, `useUpdateCredit`, `useRecordCreditPayment`, `useArchiveCredit`, `useDeleteCreditWithHistory`. |
| Services | `createCredit`, `updateCredit`, `recordCreditPayment`, `archiveCredit`, `deleteCreditWithHistory`, `getCreditOutstanding`. |
| Repositories | `creditRepository`, shared ledger/transaction repository. |
| Tables | `credits`, `transactions`, `transaction_entries`, `accounts`. |
| Business rules | Name and amount required; amount positive; creation does not move cash; payments require an active account and cannot exceed outstanding; linked payments are blocked from Records; initial owed edit is blocked once payments exist; deleting a credit with history is owner-only and destructive. |
| Dependencies | Accounts, transactions (ledger), records. |

### 11.10 Savings

| Aspect | Design |
|---|---|
| Main screens | Savings tab with Running/Completed; Add/Edit goal card; Goal detail; Deposit/Withdraw card. |
| Reusable components | `SavingsTabs`, `SavingsGoalCard`, `SavingsGoalForm`, `SavingsTransferForm`, `ProgressBar`, `CompletedGoalList`, `DeleteGoalDialog`. |
| Hooks | `useSavingsGoals`, `useSavingsGoal`, `useCreateSavingsGoal`, `useUpdateSavingsGoal`, `useRecordSavingsDeposit`, `useRecordSavingsWithdrawal`, `useArchiveSavingsGoal`, `useDeleteSavingsGoalWithHistory`. |
| Services | `createSavingsGoal`, `updateSavingsGoal`, `recordSavingsDeposit`, `recordSavingsWithdrawal`, `archiveSavingsGoal`, `deleteSavingsGoalWithHistory`, `getSavingsProgress`. |
| Repositories | `savingsRepository`, shared ledger/transaction repository. |
| Tables | `savings_goals`, `transactions`, `transaction_entries`, `accounts`. |
| Business rules | Name and target required; target positive; initial amount non-negative; initial amount greater than zero requires a source account and creates a deposit transaction; deposits positive; withdrawals cannot exceed progress; progress is derived; completion is progress ≥ target or a user close via "Withdraw everything"; a withdrawal below target returns an open goal to Running; closed goals accept no deposits; linked transactions are blocked from Records; deleting a goal with history is owner-only and destructive. See [`features/savings.md`](./features/savings.md). |
| Dependencies | Accounts, transactions (ledger), records. |

### 11.11 Settings

| Aspect | Design |
|---|---|
| Main screen | Settings (sidebar). |
| Reusable components | `SettingsSection`, `CurrencySetting`, `ThemeSetting`, `FirstDaySetting`, `ExportDataCard`, `ImportDataCard`, `AboutCard`. |
| Hooks | `useSettings`, `useUpdateSetting`, `useExportData`, `useImportData`. |
| Services | `updateSetting`, `exportBackup`, `restoreFromBackup`, `validateBackup`. |
| Repositories | `settingsRepository`, export/import queries across all tables. |
| Tables | `app_settings` and all financial tables for export/restore. |
| Business rules | Currency defaults to PHP and is configurable; changes apply to display only and do not rewrite stored integer amounts; export is versioned; locale and first day of week are display preferences (first day of week drives the date picker); restore validates format, schema version and references before clearing data, then re-runs the §10.11 integrity checks inside the restore transaction; restore is atomic; a `.db` backup is read in memory and restored through the same path, so no restart is needed; **Start over** offers two atomic resets behind a typed `RESET` confirmation and a backup prompt: *records only* (keeps accounts with opening balance 0 and categories; erases transactions, budgets, debts, credits, savings goals) and *everything* (fresh-install state including settings; IDs restart); no network. |
| Dependencies | All features for export/import, but only at the repository/service layer. |

### 11.12 Transaction creation and linked features: summary

```mermaid
flowchart TD
  FORM["Transaction form"] --> TS["Transaction service"]
  TS --> ACC["Account repository"]
  TS --> CAT["Category repository"]
  TS --> TX["Insert transaction header"]
  TX --> EN["Insert signed entries"]
  EN --> COMMIT["Commit"]
  COMMIT --> RQ["Live queries refresh"]
  RQ --> REC["Records"]
  RQ --> ANA["Analysis"]
  RQ --> BAL["Account balances"]
  RQ --> BUD["Budget spent"]

  DEBT["Debt service"] --> TX
  CREDIT["Credit service"] --> TX
  SAVE["Savings service"] --> TX
```

The key point: budgets, records, analysis, and balances are all read models over the same ledger. No feature writes another feature's derived totals.

---

## 12. Data Integrity

### 12.1 Validation layers

Validation happens in three places, each with a different purpose:

1. **Form-level validation** gives immediate feedback while typing. It is a convenience, not the authority.
2. **Service-level validation** is authoritative. It runs before any write and covers cross-entity rules.
3. **Database constraints** are the final safety net. They catch bugs and bad imports.

A rule may appear in more than one layer. That is intentional. The form layer improves UX; the service layer protects correctness; the database layer protects against application mistakes.

### 12.2 Form validation

| Field | Rule |
|---|---|
| Amount | Required; parses to a positive integer in minor units; no negative, `NaN`, or `Infinity`; respects the configured currency exponent; rejects more decimal places than allowed. |
| Account | Required for income, expense, transfer source/destination, and all payments; must be active for new selections. |
| Category | Required for income/expense; must match the transaction kind; must be active for new selections. |
| Transfer accounts | Both required; must be different; both active. |
| Date/time | Required; valid local date/time; converted to `occurred_at`, `local_date`, and `period` at write. |
| Note | Optional; trimmed; maximum length enforced. |
| Name (account/category/debt/credit/goal) | Required; trimmed; non-empty; maximum length; unique active name where applicable. |
| Debt direction | Required; `borrowed` or `lent`. |
| Debt/credit payment | Positive; cannot exceed outstanding. |
| Savings amount | Deposit positive; withdrawal positive and no more than progress. |
| Savings initial | Non-negative; if greater than zero, an active source account is required. |
| Due dates | Optional; if present, valid local date; due date should not precede start date. |

### 12.3 Service validation

Services validate the full command, not just the fields visible on one form. Examples:

- The selected category still exists and is active.
- The category kind matches the transaction type.
- The account exists and is active, unless the transaction is a historical edit that keeps an archived reference.
- The debt direction matches the payment type.
- The credit exists and the payment does not overpay.
- The savings goal exists, is not archived, and the withdrawal does not exceed progress.
- A transfer's two accounts are different.
- A budget's category is an expense category.
- A linked transaction is edited or deleted through its owning feature.

### 12.4 Database constraints

- Primary keys on every table.
- Foreign keys on every relationship.
- `ON DELETE CASCADE` only from transactions to entries.
- `ON DELETE RESTRICT` from categories/debts/credits/savings goals to transactions and budgets, so history cannot be accidentally orphaned.
- `ON DELETE RESTRICT` from accounts to entries.
- `ON DELETE SET NULL` for the optional debt account link.
- `CHECK` constraints for event type, debt direction, positive amounts, non-zero entries, and non-negative budget limits.
- Unique constraints for budget `(category_id, period)`, transaction `idempotency_key`, and active account/category names.
- Indexes for period, type, category, account, and linked entity lookups.

### 12.5 Foreign key enforcement

`PRAGMA foreign_keys = ON` is set immediately after opening the database and before migrations. It is never turned off during normal operation.

Tests must include a case that proves a violated foreign key fails. This catches the common bug where foreign keys are enabled in development but not in a build.

### 12.6 Atomic database operations

Services use one database transaction per user action. Rules:

- Do not call `db` directly inside a service transaction; use the passed `tx`.
- Do not start nested independent transactions.
- Do not perform slow non-database work inside the transaction.
- Rethrow errors so the transaction rolls back.
- Ensure the write lock serializes competing writes.
- Do not use `withExclusiveTransactionAsync` unless its foreign-key caveat is explicitly handled.

### 12.7 Archived accounts

- Archiving sets `archived_at`.
- Archived accounts are excluded from new transaction pickers.
- Archived accounts remain in historical records, balances, and totals.
- An account with entries cannot be hard-deleted; it must be archived.
- An account with no entries may be hard-deleted.
- The account's opening balance stays editable after entries exist (owner decision, 2026-11-15). Because balances are derived, every month from `opened_on` re-derives automatically; the edit form says so.

### 12.8 Archived categories

- Archiving sets `archived_at`.
- Archived categories are excluded from new transaction pickers.
- Archived categories remain on historical transactions and budgets.
- A category with transactions or budgets cannot be hard-deleted; it must be archived.
- A category with no references may be hard-deleted.
- Category kind is immutable.
- Archived expense categories still appear in historical budget views.

### 12.9 Duplicate operation protection

- **Idempotency key:** Each transaction creation form generates a unique key per save attempt. The unique index prevents a double-tap or retried submission from inserting two transactions.
- **Disabled submit:** The save button is disabled while a mutation is pending.
- **Unique budget:** `(category_id, period)` prevents two limits for the same category and month.
- **Active name uniqueness:** Prevents duplicate active account/category names.
- **Write lock:** Serializes writes so two modals cannot interleave transactions.
- **No optimistic writes:** The UI does not show a successful state until the database commit returns.

### 12.10 Monetary precision

- All amounts are integers in minor units.
- Parsing input is a string operation: split on the decimal separator, validate the fraction length, pad or truncate according to the currency exponent, and combine into an integer. Do not use `parseFloat` for stored amounts.
- Arithmetic is integer addition and subtraction. Percentages are the only place where division occurs; they are display-only and rounded with the largest-remainder method.
- Amounts are validated against JavaScript's safe integer range. A realistic personal budget is far below the limit, but the guard prevents silent precision loss.
- Currency exponent comes from settings. PHP uses 2; a future 0-decimal or 3-decimal currency is supported by changing the setting, not the schema.
- Display formatting uses `Intl.NumberFormat` with the configured locale and currency code.

### 12.11 Date and period integrity

- `occurred_at` is stored in UTC epoch milliseconds for sorting and cross-timezone stability.
- `local_date` is the date the user intended in their local timezone.
- `period` is the first seven characters of `local_date`.
- Editing the date recomputes both fields.
- Monthly reports filter by `period`; historical balance filters by `local_date`.
- A future-dated transaction is allowed. It appears in the future period and is flagged in the UI. This is useful for scheduled payments, but it must not silently appear in the current month.

### 12.12 Startup integrity diagnostics (development only)

A development diagnostic can run read-only checks:

- Every transaction has the expected number of entries for its type.
- Transfer entries sum to zero.
- Income/expense categories match their transaction type.
- `period` matches `local_date`.
- No stored derived columns exist.

Violations are logged with transaction IDs. The diagnostic never repairs data automatically. Production builds skip this check to keep startup fast.

---

## 13. Offline Strategy

### 13.1 Local-only architecture

- The only persistence is the SQLite database file in the app's private storage.
- There is no API client, auth token, sync queue, or remote cache.
- No feature depends on network availability.
- Export/restore uses the Android file picker and share sheet, not a server.

### 13.2 Local database initialization

```mermaid
sequenceDiagram
  participant U as User
  participant App as App start
  participant DB as SQLite
  participant M as Migration runner
  participant UI as Router UI

  U->>App: Launch
  App->>App: Show splash screen
  App->>DB: Open re-money.db
  App->>DB: PRAGMA WAL, foreign_keys, busy_timeout
  App->>M: Apply pending migrations
  M->>DB: DDL + migration bookkeeping
  M-->>App: Success
  App->>DB: Ensure default settings
  App->>App: Hide splash, mark ready
  App->>UI: Render Records
```

If any step fails, the app stays on the splash/recovery screen and shows an actionable error. It does not render partial screens against an unmigrated database.

### 13.3 Database persistence

- The database file is `re-money.db` in the app's private SQLite directory.
- WAL mode keeps committed data durable across process death.
- The app does not delete the database on logout because there is no logout.
- Uninstalling the app removes the database; backups are the user's responsibility.
- App updates run pending migrations without requiring network access.

### 13.4 Offline data access

All reads and writes go through the local SQLite connection. A user can:

- Open the app in airplane mode.
- Create, edit, and delete transactions.
- Browse historical months.
- View analysis and budgets.
- Manage debts, credits, and savings.
- Export a backup to local storage.

No action shows a "network unavailable" error because no action needs the network.

### 13.5 Application restart behaviour

On restart:

1. The splash screen appears.
2. The database opens.
3. PRAGMAs are set.
4. Pending migrations run.
5. Settings are loaded.
6. The last selected period is not persisted unless the product later requests it; the app starts on the current month by default.
7. Screens render from the local database.

A process kill in the middle of a write cannot corrupt the database because SQLite transactions are atomic. If the app is killed after commit, the data is present. If it is killed before commit, the transaction rolls back on the next open.

### 13.6 Import/export recommendations

#### JSON backup (primary)

- Versioned envelope:

```text
{
  formatVersion: 1,
  appVersion: "x.y.z",
  exportedAt: "ISO-8601",
  currencyCode: "PHP",
  data: {
    settings, accounts, categories, transactions,
    transactionEntries, budgets, debts, credits, savingsGoals
  }
}
```

- Export is read-only and can run while the app is open.
- Restore validates the envelope and all references before writing.
- Restore clears and inserts inside one transaction, preserving IDs and resetting autoincrement sequences.
- Restore requires explicit confirmation because it replaces all local data.
- Restore is atomic: a failed import leaves the existing database untouched.

**Why JSON is primary:** It is portable, inspectable, and versionable. It survives schema changes better than a raw file and can be validated before destructive writes.

#### SQLite file backup (secondary)

- Use Expo SQLite's serialization API to obtain a consistent snapshot, or checkpoint WAL before copying the file.
- The snapshot can be written to a user-chosen file and shared.
- As built, a `.db` backup is never swapped in as the live file. It is opened in memory (`deserializeDatabaseAsync`), its rows are read into the JSON envelope, and it is restored through the same validation and atomic transaction as JSON. No restart is needed and a bad file cannot replace the live database.
- File restore is for advanced users and exact backups. JSON remains the recommended path.

#### Backup before migrations

Before a destructive migration, the release checklist recommends testing the migration against a fixture and asking users to export a backup. The app must never silently drop financial tables.

### 13.7 Android backup and privacy

- Recommend `android.allowBackup: false` in the app config. Financial data should not be silently uploaded to a platform backup service.
- Rely on explicit user-initiated export for backup.
- No analytics SDK, crash reporter, or telemetry that sends data off-device in v1.
- No encryption in v1. The database is protected by Android app sandboxing and device lock. SQLCipher is a future option, but it requires key management and `expo prebuild`; it is not a v1 requirement.

### 13.8 Android 13 considerations

- No runtime permissions are needed for core features.
- Date/time picker and document picker work through standard Android intents.
- The app must handle scoped storage correctly by using the system picker rather than hard-coded file paths.
- The app must support edge-to-edge safe areas and Android's predictive back gesture.
- The minimum supported Android version remains whatever Expo SDK 58 declares (Android 7+); Android 13 is the reference test device.

---

## 14. Error Handling

### 14.1 Error taxonomy

| Error type | When it occurs | User message style |
|---|---|---|
| `ValidationError` | Input violates a field or cross-field rule. | Specific, actionable field message. |
| `NotFoundError` | A transaction, account, category, debt, credit, or goal no longer exists. | "This record no longer exists. Refresh the screen." |
| `ConflictError` | Duplicate active name, duplicate budget, or unique constraint. | "An item with this name already exists." |
| `InvalidStateError` | Editing/deleting a linked record from Records, overpaying a credit, withdrawing more than saved, deleting a referenced category, etc. | Explains the allowed action and, where relevant, links to the owning feature. |
| `ForeignKeyError` | A delete would orphan history despite validation. | "This item is used by existing records and cannot be deleted." |
| `StorageError` | SQLite open/read/write failure, disk full, corruption. | "The local database could not be read/written. Try again or restore a backup." |
| `MigrationError` | A migration fails at startup. | Recovery screen with retry and export guidance. |
| `UnknownError` | Unexpected exception. | Generic message with a retry action; log details in development. |

### 14.2 Error flow

```mermaid
flowchart LR
  UI["Form / screen"] --> HOOK["Mutation hook"]
  HOOK --> SVC["Service"]
  SVC --> VAL["Validation"]
  SVC --> REPO["Repository"]
  REPO --> DB[("SQLite")]
  DB --> REPO
  REPO --> WRAP["Translate SQLite error"]
  WRAP --> SVC
  VAL --> ERR["Typed AppError"]
  WRAP --> ERR
  ERR --> HOOK
  HOOK --> UIERR["Field error / toast / recovery screen"]
```

- Validation errors return field-level details where possible.
- Expected business errors are typed and carry a stable code.
- Unexpected errors are logged in development with context, but never include sensitive financial notes in production logs.
- The UI never displays raw SQLite messages.

### 14.3 Repository error translation

Repositories wrap database calls and map known SQLite errors:

- Unique constraint → `ConflictError`.
- Foreign key constraint → `ForeignKeyError`.
- Not found on update/delete → `NotFoundError`.
- Disk I/O or corruption → `StorageError`.
- Anything else → `UnknownError` with the original cause preserved for development.

Services do not parse SQLite error strings. That knowledge stays in the persistence layer.

### 14.4 Transaction rollback

If a service throws inside a database transaction, the transaction callback rethrows. Drizzle/SQLite rolls back. The UI receives the typed error. There is no code path that catches an error, continues writing, and commits anyway.

### 14.5 UI error surfaces

| Surface | Use |
|---|---|
| Inline field error | Invalid amount, missing account/category, duplicate name. |
| Snackbar/toast | Successful save, non-blocking failure, archived/deleted confirmation. |
| Alert/confirmation dialog | Destructive delete, restore, overwrite budget copy. |
| Recovery screen | Database initialization or migration failure. |
| Error boundary | Unexpected render error in a screen. |

A screen-level error boundary prevents one broken tab from taking down the whole app. The root error boundary handles catastrophic failures.

### 14.6 Migration failure

If migrations fail:

- Do not delete the database.
- Keep the splash/recovery screen visible.
- Show the migration version and a safe error identifier.
- Offer "Retry" and, when possible, "Export database" so the user can preserve data.
- Log detailed diagnostics in development.
- Provide a documented recovery path for the developer: inspect the migration, fix it, ship a new build; never edit an already-applied migration in place.

### 14.7 No silent inconsistency

The following are forbidden:

- Catching a database error and continuing as if the write succeeded.
- Updating a header without entries (or vice versa) outside a transaction.
- Showing a success message before the commit resolves.
- Auto-deleting rows to "fix" a constraint error.
- Recomputing a stored balance with a best-effort fallback.

If the app cannot complete a financial operation correctly, it must fail visibly and leave the database unchanged.

---

## 15. Testing Strategy

### 15.1 Test pyramid

```text
        ┌─────────────────────┐
        │ E2E / device flows  │  few, slow, high confidence
        ├─────────────────────┤
        │ Integration tests   │  services + SQLite + migrations
        ├─────────────────────┤
        │ Unit tests          │  pure calculations and validation
        └─────────────────────┘
```

The financial logic receives the most unit and integration coverage. UI tests focus on navigation and critical flows, not on every style.

### 15.2 Unit tests

Pure functions, no database, no React:

- **Money:** parse string to minor units; reject too many decimals; format minor units; handle zero, large values, and configured exponents; largest-remainder percentage rounding.
- **Dates:** local date and period derivation; month boundaries; leap years; previous/next month; end-of-month date; timezone-independent period strings.
- **Validation:** amount, name, note, date, debt direction, payment limits, transfer account distinctness, category kind.
- **Derived calculations:** account balance, monthly income/expense, budget spent, debt outstanding, credit outstanding, savings progress/completion, category percentages, cash-flow grouping.
- **Invariants:** expected entry counts/signs per transaction type; type-to-linked-entity matching.

Unit tests must not depend on the system clock. Pass dates and "now" explicitly.

### 15.3 Integration tests

Use `better-sqlite3` with the generated migrations and the same Drizzle schema. Each test gets a fresh in-memory or temporary-file database. Enable foreign keys. Do not use the production database file.

Required scenarios:

| Area | Scenarios |
|---|---|
| Migrations | Apply all migrations to an empty database; apply new migrations to a previous-version fixture; verify data survives. |
| Accounts | Create, rename, archive; balance with opening balance and entries; historical balance before/after `opened_on`; delete restricted with entries. |
| Categories | Create income/expense; duplicate active name rejected; kind immutable; archive with transactions; delete restricted. |
| Income/expense | Create; edit amount/date/account/category; delete; balance and monthly summary update; period recomputed on date edit. |
| Transfers | Create; two entries; sum zero; source/dest balances; same-account rejected; no income/expense effect. |
| Debt | Create borrowed/lent with and without account; outstanding; partial repayment/collection; overpayment allowed and shown; wrong direction rejected; linked transaction created; delete-with-history restores balances. |
| Credit | Create; outstanding; partial payment; overpayment rejected; payment transaction linked; delete-with-history restores balances. |
| Savings | Create with zero initial; create with initial and account; deposit; withdrawal; over-withdrawal rejected; progress; completion at target; withdrawal reopens; delete-with-history restores balances. |
| Budgets | Set/update limit; unique conflict; spent derived; copy from past month; merge/overwrite; no carryover. |
| Records | Monthly filter; all types shown; deleted transactions disappear; total balance at month end. |
| Analysis | Category grouping; percentages; expense/income separation; transfers excluded; cash-flow grouping includes non-operating types. |
| Atomicity | Force a failure after header insert; assert no header/entry remains. |
| Constraints | Foreign key violation; check constraint; unique idempotency key. |
| Backup/restore | Export fixture; validate; restore into empty DB; data and IDs preserved; failed validation leaves DB unchanged. |

### 15.4 E2E / device tests

Use Maestro (or an equivalent flow runner) on an Android 13 emulator or device. Cover the critical paths:

1. First launch, empty states, create first account and category.
2. Create income, expense, and transfer; verify records and headers.
3. Edit and delete an ordinary transaction; verify balances and totals.
4. Set a budget; add an expense; verify spent and remaining.
5. Open Analysis in all three modes.
6. Create a borrowed debt with an account; make a partial payment; verify outstanding.
7. Create a credit; make a payment; verify outstanding.
8. Create a savings goal with an initial amount; deposit; withdraw; complete.
9. Attempt to delete a linked transaction from Records; verify it is blocked.
10. Export a backup and restore it on a clean install.

E2E tests run less frequently than unit/integration tests but are required before release.

### 15.5 Migration tests

- **Fresh install:** all migrations apply with no error.
- **Upgrade path:** a fixture database at the previous release schema migrates to the current schema with data intact.
- **Constraint preservation:** foreign keys and indexes exist after migration.
- **Rollback safety:** a deliberately failing migration leaves the transaction rolled back and the previous schema intact.
- **Backup/restore compatibility:** an exported JSON from the previous format version is accepted or rejected with a clear version error.

### 15.6 Test data and isolation

- Use builders such as `makeAccount`, `makeCategory`, `makeTransaction`, `makeDebt`, `makeSavingsGoal`.
- Use deterministic IDs and dates in tests.
- Never rely on the device clock.
- Use a fresh database per integration test or wrap each test in a transaction that rolls back.
- Do not share mutable fixtures between tests.

### 15.7 Coverage expectations

| Area | Target |
|---|---|
| Money and date utilities | 100% of branches. |
| Financial calculators | 100% of branches. |
| Services (create/edit/delete per event) | At least 90% lines/branches. |
| Repositories | At least 80%, prioritizing queries used by balances/reports. |
| UI components | Smoke and critical-flow coverage; no arbitrary percentage target. |
| Migrations | Every migration tested on fresh and upgrade paths. |

### 15.8 CI commands

```text
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration
```

E2E runs on a scheduled/CI emulator job and before release. A release is not approved if typecheck, lint, unit, integration, or the migration upgrade test fails.

---

## 16. Development Roadmap

The milestones are ordered so that financial foundations are correct before advanced features. Each milestone ends with a working app and tests. Do not start a milestone that depends on an incomplete invariant.

### Milestone 0 — Project foundation and navigation shell

| Item | Detail |
|---|---|
| Objective | A runnable Expo SDK 58 Android app with navigation, database initialization, and quality tooling. |
| Features | Expo Router root layout, drawer, tabs, shared header, theme, splash, database client, migration runner skeleton, lint/typecheck/test setup. |
| Files/folders | `app/`, `src/db/client.ts`, `src/db/migrate.ts`, `src/providers/`, `src/shared/theme/`, `src/shared/components/AppHeader.tsx`, `app.json`, `tsconfig.json`, `babel.config.js`, `metro.config.js`, `drizzle.config.ts`, `jest.config.js`. |
| Dependencies | None. |
| Expected output | App boots on Android 13 to an empty Records screen; tabs and drawer navigate; database file is created; a no-op migration runs; tests and lint pass. |
| Acceptance criteria | No SQL in routes/components; splash stays until DB ready; root error screen works; Android back behaviour is correct. |
| Tests | App smoke test; fresh database initialization; migration runner test. |

### Milestone 1 — Database schema, migrations, and utilities

| Item | Detail |
|---|---|
| Objective | Complete, tested schema and the pure financial utilities used by every feature. |
| Features | All tables, constraints, indexes, relations, generated migrations, PRAGMAs, default settings, money/date/error utilities. |
| Files/folders | `src/db/schema/*`, `src/db/migrate.ts`, `src/db/seed.ts`, `src/shared/lib/money.ts`, `dates.ts`, `errors.ts`, `ids.ts`, `drizzle/`, `tests/integration/db/`. |
| Dependencies | Milestone 0. |
| Expected output | Fresh migration applies; upgrade fixture migrates; constraints reject invalid rows; money/date utilities pass unit tests. |
| Acceptance criteria | Foreign keys enforced; WAL enabled; indexes present; no stored derived values; settings seeded without overwriting user values. |
| Tests | Unit: money, dates, validators. Integration: fresh/upgrade migrations, constraints, PRAGMAs. |

### Milestone 2 — Accounts and categories

| Item | Detail |
|---|---|
| Objective | Complete account and category management with archive/delete rules. |
| Features | Accounts tab, Categories tab, add/edit cards, summaries, archive flows, active-name uniqueness, picker data. |
| Files/folders | `src/features/accounts/**`, `src/features/categories/**`, `app/(drawer)/(tabs)/accounts.tsx`, `categories.tsx`, `app/(modals)/account.tsx`, `category.tsx`. |
| Dependencies | Milestone 1. |
| Expected output | User can create, rename, archive, and delete unreferenced accounts/categories. Archived items disappear from pickers but remain in history. |
| Acceptance criteria | Components contain no SQL; services enforce rules; balances derive from opening balance and entries; empty states guide first use. |
| Tests | Unit: name/amount validation. Integration: CRUD, uniqueness, archive/delete restrictions, historical balance. |

### Milestone 3 — Ordinary transactions and records

| Item | Detail |
|---|---|
| Objective | Income, expense, and transfer creation with full edit/delete, records list, and period summary. |
| Features | Transaction modal with type tabs, account/category pickers, keypad, date/time, note; records list; transaction detail; delete confirmation; shared period header; FAB. |
| Files/folders | `src/features/transactions/**`, `src/features/records/**`, `app/(modals)/transaction.tsx`, `app/(drawer)/(tabs)/records.tsx`, `src/providers/PeriodProvider.tsx`, shared components. |
| Dependencies | Milestone 2. |
| Expected output | User can add income, expense, and transfer; edit any ordinary transaction; delete; see monthly expense/income/total balance; header red/green rules work. |
| Acceptance criteria | One transaction transaction per action; balances derived; transfers do not affect income/expense; type immutable; linked actions are not yet present. |
| Tests | Unit: entry-shape rules, money/date. Integration: create/edit/delete for all three types, summaries, atomic rollback, idempotency. |

### Milestone 4 — Analysis

| Item | Detail |
|---|---|
| Objective | Expense, Income, and Cash Flow analysis for the selected month. |
| Features | Mode selector, SVG donut, legend, breakdown list, cash-flow summary, empty states. |
| Files/folders | `src/features/analysis/**`, `app/(drawer)/(tabs)/analysis.tsx`, shared `ProgressBar`/`MoneyText`. |
| Dependencies | Milestone 3. |
| Expected output | Donut and breakdown match records for expense/income; cash-flow view separates non-operating movements; transfers are internal. |
| Acceptance criteria | Percentages sum to 100%; no debt/savings/credit inflation of income/expense; zero-total handling; accessible labels. |
| Tests | Unit: grouping, percentages, largest remainder. Integration: analysis queries by period/type. |

### Milestone 5 — Budgets

| Item | Detail |
|---|---|
| Objective | Monthly budgets per expense category with copy-from-past-month. |
| Features | Budget header, set budget, progress bar, budgeted/unbudgeted sections, copy modal, spent/remaining. |
| Files/folders | `src/features/budgets/**`, `app/(drawer)/(tabs)/budget.tsx`. |
| Dependencies | Milestones 2 and 3. |
| Expected output | User can set limits, see derived spent, copy budgets from any past month, and distinguish budgeted from unbudgeted categories. |
| Acceptance criteria | Spent updates after expense edits/deletes; unique per category/month; income categories cannot be budgeted; copy is atomic. |
| Tests | Unit: spent/remaining. Integration: set/update/unique, copy merge/overwrite, no carryover. |

### Milestone 6 — Debt and credit

| Item | Detail |
|---|---|
| Objective | Borrowing/lending and credit payment tracking with linked ledger transactions. |
| Features | Debt/Credit tabs, add/edit debt, add/edit credit, payments/collections, payment history, outstanding summaries, linked record blocking. |
| Files/folders | `src/features/debts/**`, `src/features/credits/**`, `app/(drawer)/debt/**`, `app/(modals)/debt.tsx`, `payment.tsx`, `credit.tsx`, shared `PaymentForm`. |
| Dependencies | Milestone 3 (ledger and records). |
| Expected output | Account-funded debt creation appears in records and changes the account; outstanding is derived; payments/collections update it; credits are liabilities with payments; linked records cannot be deleted from Records. |
| Acceptance criteria | All linked writes atomic; credit overpayment blocked (debt overpayment allowed since 2026-11-16); direction rules enforced; delete-with-history is owner-only and restores balances; no income/expense inflation. |
| Tests | Unit: outstanding, payment limits, direction rules. Integration: with/without account, partial payments, overpayment, linked deletion, atomicity. |

### Milestone 7 — Savings

| Item | Detail |
|---|---|
| Objective | Savings goals with initial funding, deposits, withdrawals, and derived completion. |
| Features | Running/Completed tabs, goal creation with optional initial amount and required account, deposit/withdraw, progress bar, reopen on withdrawal, linked record blocking. |
| Files/folders | `src/features/savings/**`, `app/(drawer)/savings/**`, `app/(modals)/savings-goal.tsx`, `savings-transfer.tsx`. |
| Dependencies | Milestone 3 (ledger and records), Milestone 2 (accounts). |
| Expected output | Goal creation with initial amount creates a deposit transaction; deposits/withdrawals update progress and account balances; completion is derived. |
| Acceptance criteria | Withdrawal above progress blocked; goal moves between Running and Completed automatically; linked records cannot be deleted from Records; delete-with-history restores balances. |
| Tests | Unit: progress/completion. Integration: initial deposit, deposit/withdraw, over-withdrawal, completion/reopen, atomicity. |

### Milestone 8 — Settings, export/restore, and polish

| Item | Detail |
|---|---|
| Objective | Production-ready local settings, backup/restore, and UX hardening. |
| Features | Currency/locale/theme/first-day settings, JSON export/restore, SQLite backup guidance, error boundaries, empty states, accessibility, performance pass. |
| Files/folders | `src/features/settings/**`, `app/(drawer)/settings.tsx`, `src/shared/components/` polish, export/import services. |
| Dependencies | Milestones 1–7. |
| Expected output | User can change currency display, export a backup, restore it atomically, and recover from errors. |
| Acceptance criteria | Restore validation; failed restore leaves data untouched; no network calls; currency change does not rewrite amounts; accessibility checks pass. |
| Tests | Unit: backup validation. Integration: export/restore, ID/sequence preservation, failure rollback. |

### Milestone 9 — Hardening, migration upgrade, and release

| Item | Detail |
|---|---|
| Objective | Release candidate on Android 13 with verified migrations and critical flows. |
| Features | E2E suite, migration upgrade fixture, performance/index review, release checklist, app config/privacy review. |
| Files/folders | `tests/e2e/`, `tests/integration/migrations/`, `app.json`, release notes. |
| Dependencies | Milestones 0–8. |
| Expected output | Installable APK/AAB; critical flows pass on Android 13; upgrade from the previous build preserves data. |
| Acceptance criteria | Typecheck, lint, unit, integration, migration upgrade, and E2E pass; no known data-integrity bug; `allowBackup` decision documented. |
| Tests | Full suite plus manual device smoke test. |

### Milestone dependency graph

```mermaid
flowchart LR
  M0["M0 Foundation"] --> M1["M1 Schema/Utilities"]
  M1 --> M2["M2 Accounts/Categories"]
  M2 --> M3["M3 Transactions/Records"]
  M3 --> M4["M4 Analysis"]
  M2 --> M5["M5 Budgets"]
  M3 --> M5
  M3 --> M6["M6 Debt/Credit"]
  M2 --> M7["M7 Savings"]
  M3 --> M7
  M1 --> M8["M8 Settings/Backup"]
  M4 --> M8
  M5 --> M8
  M6 --> M8
  M7 --> M8
  M8 --> M9["M9 Hardening"]
```

---

## 17. Architectural Decisions

Each decision is recorded with its context, choice, and consequence. This makes it possible to revisit a choice later without guessing why it was made.

### ADR-001 — Use a single local SQLite database

- **Context:** The app must work offline and store all financial data on the device.
- **Decision:** Use Expo SQLite with one database file and one connection.
- **Why:** It is the simplest durable local store supported by Expo, requires no server, and supports transactions, foreign keys, and indexes.
- **Consequence:** Data is device-local. Backup/export is a user-facing feature. Uninstalling the app removes data unless exported.

### ADR-002 — Feature-based modules with explicit layers

- **Context:** The requirements span several domains that share financial data.
- **Decision:** Organize by feature, with components/hooks/services/repositories inside each feature, and enforce one-way dependencies.
- **Why:** A junior developer can find all budget code in one place, while the layers prevent SQL from leaking into UI and business rules from leaking into components.
- **Consequence:** Some read models (for example, records and analysis) query the same tables independently. This is accepted for cohesion and simplicity.

### ADR-003 — Signed entry ledger with derived balances

- **Context:** Account balances, records, analysis, and budgets must never drift.
- **Decision:** Store every cash movement as a transaction plus signed entries. Derive balances and totals from entries and transaction types. Do not store `current_balance` or `spent`.
- **Why:** Derived values are self-correcting after edits and deletes. There is no second source of truth to update.
- **Consequence:** Reads do aggregation work. Indexes and period filters keep it fast for personal-scale data. A future cache must remain rebuildable from the ledger.

### ADR-004 — Integer minor units

- **Context:** Floating-point money causes rounding drift.
- **Decision:** Store all monetary values as integers in the smallest currency unit.
- **Why:** Integer arithmetic is exact. Parsing and formatting are the only places where decimal strings are involved.
- **Consequence:** The UI must convert input strings carefully and use a currency exponent. Percentages are display-only and rounded explicitly.

### ADR-005 — Transaction header plus entries

- **Context:** Income/expense need one cash line; transfers need two; debt/savings flows need a link to their owning entity.
- **Decision:** Use `transactions` for meaning and `transaction_entries` for cash effects.
- **Why:** One model handles all event types. Analysis filters by header type; balances sum entries. Linking is a foreign key, not a naming convention.
- **Consequence:** Every write must create a consistent header/entry set atomically. Tests enforce the expected shape per type.

### ADR-006 — First-class debt, credit, and savings entities

- **Context:** Debt repayment, credit payments, and savings progress need more than a transaction row.
- **Decision:** Keep debts, credits, and savings goals as their own tables and link their cash movements through transaction foreign keys.
- **Why:** Names, due dates, notes, direction, initial owed amounts, and targets are entity data, not ledger data. Linking preserves history while keeping the ledger as the cash source of truth.
- **Consequence:** Owning features must update both the entity and the ledger atomically. Deleting a linked parent with history must be handled by the owning feature.

### ADR-007 — Denormalize local date and period

- **Context:** Monthly grouping must be stable across timezone changes and app restarts.
- **Decision:** Store `occurred_at`, `local_date`, and `period` together; recompute `local_date`/`period` only when the user edits the date.
- **Why:** It makes monthly queries indexable and prevents a transaction from silently moving between months.
- **Consequence:** There is a small amount of duplicated information. Service tests verify that `period` matches `local_date`.

### ADR-008 — Archive referenced entities; block linked record deletion in Records

- **Context:** Hard-deleting categories/accounts/debts/savings goals can orphan history. Deleting a funding transaction can desynchronize a linked entity.
- **Decision:** Archive referenced accounts/categories. Linked transactions are not deletable from Records; the owning feature manages edits and destructive deletes. Hard delete is allowed only when there is no history.
- **Why:** It preserves the meaning of historical records and prevents confusing "debt without funding" or "goal without deposits" states.
- **Consequence:** The UI must explain why an action is blocked and route the user to the correct feature.

### ADR-009 — Drizzle Kit migrations applied at startup

- **Context:** Users install updates over existing databases.
- **Decision:** Generate migrations with Drizzle Kit, bundle them, and apply them during app startup before rendering. Never use `push` in production.
- **Why:** It guarantees the schema matches the code and provides a repeatable upgrade path.
- **Consequence:** Migration failures need a recovery screen. Migrations are append-only and must be reviewed and tested.

### ADR-010 — No global state library; use live queries and context

- **Context:** The app has database-driven lists and summaries plus a few cross-cutting settings.
- **Decision:** Use Drizzle live queries for data, React context for database/settings/period, and local state for forms. Do not add Redux/Zustand/React Query.
- **Why:** It avoids a second cache and stale-data bugs. The app's state is small.
- **Consequence:** If a live query does not refresh in a specific edge case, the fallback is a focus refresh, not a global store.

### ADR-011 — Custom SVG donut chart

- **Context:** Analysis needs a donut/pie chart; the stack does not include a chart library.
- **Decision:** Draw the donut with `react-native-svg`.
- **Why:** It is Expo-supported, offline, small, and fully controllable. It avoids a heavyweight chart dependency for one visual.
- **Consequence:** The chart code must handle empty data, rounding, colors, and accessibility labels.

### ADR-012 — Separate cash-flow analysis from income/expense analysis

- **Context:** The requirements say debt and savings should appear in Analysis, but treating them as income/expense would distort budgets and spending.
- **Decision:** Keep Expense and Income views strictly ordinary. Add a separate Cash Flow view for all movements, including transfers listed as internal.
- **Why:** It satisfies visibility without corrupting the meaning of income, expense, and budget spent.
- **Consequence:** The Analysis screen has three modes and must explain the difference in plain language.

### ADR-013 — Savings initial amount is a real deposit

- **Context:** A savings goal's starting amount could be an arbitrary number or a real cash movement.
- **Decision:** Require a source account when the initial amount is greater than zero and create a `savings_deposit` transaction.
- **Why:** It keeps account balances and savings progress consistent. The initial amount then has one source of truth: the ledger.
- **Consequence:** Creating a goal is sometimes a two-row financial operation (goal + transaction) and must be atomic.

### ADR-014 — JSON backup plus optional SQLite snapshot

- **Context:** Users need a way to preserve data if the phone is lost or the app is reinstalled.
- **Decision:** Provide a versioned JSON export/restore as the primary mechanism, with an optional SQLite snapshot for exact backups.
- **Why:** JSON is portable, inspectable, and validatable before a destructive restore. SQLite is exact but less forgiving.
- **Consequence:** Restore must validate references and run atomically. SQLite restore requires a restart.

### ADR-015 — No financial seed data

- **Context:** The app needs accounts and categories before a transaction can be created.
- **Decision:** Start empty and guide the user through empty states. Seed only default settings.
- **Why:** It avoids inventing financial data and keeps the first user-created account meaningful. The empty-state guidance solves the onboarding problem without hidden rows. The tutorial (2026-12-03) uses sample amounts on screen only and writes no financial rows.
- **Consequence:** First-run UX must be well designed. The FAB must explain missing prerequisites.

### ADR-016 — Disable Android automatic backup

- **Context:** The database contains sensitive financial data.
- **Decision:** Recommend `android.allowBackup: false` and rely on explicit user exports.
- **Why:** It prevents silent cloud backup of financial data and makes the user's backup choice explicit.
- **Consequence:** Users who do not export cannot recover data after uninstalling. The Settings screen must make export discoverable.

---

## 18. Open Questions and Assumptions

### 18.1 Confirmed product decisions

These are no longer open:

- Analysis has a separate Cash Flow view; income/expense totals stay ordinary.
- Linked transactions are blocked from Records and managed by their owning feature.
- Ordinary transactions support full edit.
- Savings initial amount requires a source account and creates a deposit.
- PHP is the default currency, configurable in Settings.
- Total Balance is the all-account balance at the end of the selected month.

### 18.2 Assumptions to validate during implementation

| ID | Assumption | Recommendation |
|---|---|---|
| A-01 | The app starts with no accounts or categories. | Keep empty states and first-run guidance. Revisit only if user testing shows friction. |
| A-02 | Negative account balances are allowed with a warning. | Allow them; blocking transfers/expenses would frustrate users who record offline. Do not hide the warning. |
| A-03 | Debt/credit interest schedules, fees, and write-offs are out of scope. Interest paid on top of a debt counts as expense/income automatically (2026-12-03). | Record others as ordinary expenses if needed. Add first-class support only if the product requires amortization. |
| A-04 | Savings progress is not part of Total Balance. | Show it separately in Savings. A future "net worth" card can combine accounts + savings − payables + receivables. |
| A-05 | ~~Account opening balance is editable only before the first transaction.~~ **Superseded 2026-11-15:** the owner wants it editable at any time. | Implemented: the service allows the edit; derived balances update everywhere. |
| A-06 | Credit card purchases are not captured; credit is an existing owed balance. | Keep v1 simple. Add purchase capture only with a clear product decision. |
| A-07 | Partial debt/credit payments are allowed. Credit overpayment is blocked; **debt overpayment is allowed** (owner decision 2026-11-16, e.g. interest) and the extra counts as expense/income (2026-12-03). | Implemented. |
| A-08 | Budget "Total spent" means spending in budgeted categories. Unbudgeted categories have their own subtotal. | Show both clearly so the user is not misled. |
| A-09 | Accounts/Categories header totals are all-time. | Keep all-time because those tabs have no month selector. |
| A-10 | Budget copy merges into the target month and asks before overwriting existing limits. | Implement merge + confirmation; never silently overwrite. |
| A-11 | Future-dated transactions are allowed and appear in their future period. | Flag them in the form/records. Do not include them in the current month. |
| A-12 | Category kind is immutable. | Enforce in the service; create a new category instead. |
| A-13 | Transfers with fees are not modeled. | Record the fee as a separate expense if needed. |
| A-14 | The app is single-user and single-currency. | Keep settings single-valued. Do not add per-account currency. |
| A-15 | No app lock or database encryption in v1. | Rely on the Android app sandbox and device lock. Document SQLCipher as a future option. |
| A-16 | No automatic cloud/Android backup. | Set `allowBackup: false`; make export prominent in Settings. |
| A-17 | The first day of the week does not affect monthly periods. | Store it as a display preference only. Monthly periods remain calendar months. |
| A-18 | Percentage display uses largest-remainder rounding. | Implement in the analysis utility and test the sum-to-100 rule. |

### 18.3 Product questions — resolved (2026-11-15)

The owner answered 6 and 7 and 5 directly, and asked that MoneyWallet's behaviour decide the rest (see `docs/features/`).

| # | Question | Decision | Source |
|---|---|---|---|
| 1 | Should completed savings goals remain editable? | A goal that reached its target accepts withdrawals and returns to Running if it drops below target. "Withdraw everything" closes it; a closed goal accepts no deposits until reopened from its detail card. Its movements stay editable. | MoneyWallet (`complete` flag, withdraw everything) |
| 2 | Should archived accounts appear in the Accounts tab by default? | No. They are in a collapsed "Archived" section with Restore. | MoneyWallet (archived wallets kept out of the main list) |
| 3 | Should deleting a debt/credit/goal with history be supported? | Yes, from its detail card only, with a strong confirmation. It deletes the parent and all linked transactions atomically. Archive remains available. | MoneyWallet (`deleteDebt`/`deleteSaving` remove their transactions) |
| 4 | Should a transaction be duplicable? | No. | MoneyWallet has no duplicate action |
| 5 | Should the + form remember the last account/category? | It remembers the **last account** (the From account for transfers) in `app_settings.last_account_id`. The category is never remembered. | Owner |
| 6 | Custom app icon/splash? | Yes. The Lucide `wallet` glyph (the spec's icon set) in white on the primary blue `#1E6FD9`, generated by `scripts/make-icons.mjs`. | Owner (spec: Lucide, "RE-Money") |
| 7 | Edit the opening balance after transactions exist? | Yes, directly; no adjustment transaction. | Owner |

### 18.4 Migration considerations if a scaffold already exists

If implementation begins from an existing Expo scaffold, check the following before applying this architecture:

- Does the scaffold already use Expo Router? If not, migrate the navigation first; do not mix React Navigation stacks with router files.
- Does it use a different SQLite library? Replace it with `expo-sqlite` and Drizzle; do not maintain two database clients.
- Does it already have a schema or migrations? Compare table names, money storage, and balance handling against this document. Never silently keep a floating-point money column; migrate it to integer minor units with a tested conversion.
- Does it already store account balances? Remove the stored balance after deriving it and verifying parity with the ledger.
- Does it use a global state store? Keep it only if it solves a real problem; otherwise remove it to avoid dual sources of truth.
- Does it use a chart library? Keep it only if it is already a dependency and supported offline; otherwise use SVG.
- Does it use a different navigation header? Replace it with the shared `AppHeader` to meet the reusable-header requirement.
- Does it have tests? Add the financial unit and migration tests before adding features; do not build advanced features on an untested ledger.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| Account | A real place where money is held; has an opening balance and derived balance. |
| Entry | A signed row in `transaction_entries` that changes one account balance. |
| Transaction | A header describing a financial event; owns one or more entries. |
| Ordinary transaction | Income, expense, or transfer. |
| Linked transaction | A debt, credit, or savings cash movement tied to an owning entity. |
| Cash movement | Any event that changes a real account balance. |
| Operational analysis | Expense and income reporting, excluding transfers and financing/savings movements. |
| Cash-flow analysis | Reporting of all cash movements, with transfers shown as internal. |
| Minor units | The smallest currency unit, for example centavos for PHP. |
| Period | A `YYYY-MM` month key. |
| Local date | The calendar date in the user's timezone at the time of the event. |
| Archived | Hidden from new-entry pickers but retained in history. |

## Appendix B — Quick reference: what updates when a transaction changes

| Action | Account balance | Records | Income/expense analysis | Cash-flow analysis | Budget spent | Debt outstanding | Credit outstanding | Savings progress |
|---|---|---|---|---|---|---|---|---|
| Add income | +A | Yes | Income +A | Inflow +A | No | No | No | No |
| Add expense | −A | Yes | Expense +A | Outflow −A | +A | No | No | No |
| Add transfer | −A / +A | Yes | No | Internal | No | No | No | No |
| Borrow with account | +A | Yes | No | Inflow +A | No | +A | No | No |
| Lend with account | −A | Yes | No | Outflow −A | No | +A (receivable) | No | No |
| Repay debt | −A | Yes | Extra only (expense) | Outflow −A | Extra only | −A | No | No |
| Collect debt | +A | Yes | Extra only (income) | Inflow +A | No | −A (receivable) | No | No |
| Pay credit | −A | Yes | No | Outflow −A | No | No | −A | No |
| Save deposit | −A | Yes | No | Outflow −A | No | No | No | +A |
| Save withdrawal | +A | Yes | No | Inflow +A | No | No | No | −A |
| Edit ordinary | Recompute | Update | Recompute | Recompute | Recompute | No | No | No |
| Delete ordinary | Recompute | Remove | Recompute | Recompute | Recompute | No | No | No |
| Edit/delete linked | Recompute | Update | Debt extras recompute | Recompute | Debt extras recompute | Recompute | Recompute | Recompute |

All "recompute" values are derived from the ledger; no manual aggregate update is required.
