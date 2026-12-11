# RE-Money — agent notes

## Project

- Offline-first Android budgeting app. Expo SDK 58 / React Native 0.88 / React 19.3 / TypeScript / Expo Router / expo-sqlite + Drizzle. Target Android 13. No backend, API, auth, cloud DB, or network calls in core features. One approved exception: optional daily exchange-rate downloads for foreign-currency recurrences (`src/features/exchangeRates/services/rateClient.ts`, switchable off in Settings). Never add other network calls, and never call the network inside a DB transaction.
- Read `docs/architecture.md` before feature work; §10 (ledger) and §12 (integrity) are binding. Product spec: `docs/Android-Budget-App.md`.
- First implementation of every screen exists (M0–M8 scope: including backup/restore, reset (records only / everything), recurrences, Recently deleted bin with Undo, locale and first-day settings, error boundaries, and the recovery screen; no automated tests or release work yet). Full schema + migrations exist. Feature behaviour follows MoneyWallet per `docs/features/*.md`; see `CLAUDE.md` for the code map. Inspect `src/` before changing behavior.

## Commands

- npm is the package manager (`package-lock.json`); there is no bun lock.
- `npx expo install <pkg>` for Expo/RN packages. Do not `npm install` them directly.
- `npm run lint`
- `npm run typecheck` (`tsc --noEmit`)
- `npm run start` / `npm run android` start the Metro dev server, not a native build.
- `npx expo run:android` creates a development build on a device/emulator (needs Java 17 + Android SDK; not installed in this WSL).
- Installable APK: `npx eas-cli@latest build -p android --profile preview` (EAS cloud, project `@shogunex/RE-Money`). `production` profile makes an AAB for the Play Store. Expo stores the signing keystore; never regenerate it or existing installs can't update.
- Release rules (owner, binding):
  1. **Never build with EAS unless the owner explicitly asks for a build** in that message. Finishing a change, a version bump, or an earlier build request is not permission.
  2. **Every user-visible change goes in the update history** (`src/features/settings/updateHistory.ts`, shown in sidebar → About), recorded in the same task that makes the change. If the newest entry is already dated (built), add a new top entry for the next build (next version, `versionCode` + 1, `date: null`) and list the change there; otherwise add it to the existing undated entry. Build 1 is intentionally not listed.
  3. **Change the version on every EAS build.** Before building: bump `expo.version` and increase `expo.android.versionCode` by 1 in `app.json` (`eas.json` uses `appVersionSource: local`), make the top update-history entry use the same version and build number, and set its `date` to the build day.
- Versioning (`expo.version`): small changes/fixes → bump the patch (1.0.0 → 1.0.1); a significant new feature (e.g. recurrences, foreign currencies) → bump the minor and reset the patch (1.0.x → 1.1.0).
- `npx expo-doctor`
- `npm run db:generate` / `npm run db:check` (drizzle-kit)
- No Jest/test script is configured yet; do not claim tests pass.
- `example/` is a moved starter and is gitignored; do not edit it. If tsc reports errors there, exclude `example` in `tsconfig.json` (it is currently included by `**/*.ts`).
- When a feature's behaviour, button name or place changes, update its page in `src/features/tutorial/content.ts` in the same task (`docs/features/tutorial.md`).
- Run lint and typecheck before declaring a task done.

## Architecture boundaries

- Routes live in `src/app/`. The architecture document's `app/` path means `src/app/` in this repository.
- Dependency direction: presentation → hooks → services → repositories → `src/db`. No SQL/Drizzle in components or hooks; no business rules in components.
- `src/db/client.ts` is the only SQLite/Drizzle connection. Keep `enableChangeListener: true` for live queries, the WAL/foreign_keys/busy_timeout PRAGMAs, and `withWriteLock` for writes.
- Schema source is `src/db/schema/index.ts`; `drizzle.config.ts` points there. Root `db/schema.ts` is a stale duplicate — edit the `src` file.
- Generated migrations live in `drizzle/`; never edit an applied migration. `.sql` bundling depends on `babel-plugin-inline-import` (`.sql`) and Metro's `sql` source extension.
- `initializeDatabase()` sets PRAGMAs, runs migrations, then seeds default settings. `DatabaseProvider` keeps the splash up and shows a recovery screen on failure.
- Drizzle's expo-sqlite `db.transaction()` is synchronous: never pass an async callback. Write through `runWrite((tx) => ...)` in `src/db/client.ts` (write lock + transaction + error translation) using sync `.run()/.get()/.all()`.

## Financial rules

- Money is integer minor units (`*_minor`), never floats/REAL.
- Account balances and totals are derived from ledger entries. Never add stored balance, spent, or outstanding columns.
- All financial writes are atomic Drizzle transactions wrapped with `withWriteLock`.
- Transfers must not affect income, expense, or budget. Debt, credit, and savings movements belong in the separate Cash Flow analysis, not ordinary income/expense. One exception: what is paid/received beyond a debt's amount is an expense/income (derived, never stored; `docs/features/debts.md` → Extras).
- Linked debt/credit/savings transactions cannot be deleted from Records; edit or delete them via the owning feature.
- Every delete must call `captureToTrash(tx, …)` (src/features/trash) inside the same `runWrite`, before deleting, so it can be undone for 2 days. Never add a "deleted" flag column; deleted rows live only in the `trash` table.
- Credit accounts (`accounts.kind = 'credit'`, limit = opening balance) are spent/transferred *from* only; every such expense/transfer creates a credit (`credits.source_transaction_id`) via `insertOrdinaryTransaction`, and its payments replenish the account. Excluded from Total balance. See `docs/features/debts.md`.
- Archive referenced accounts and categories instead of hard-deleting them. Signed entries: positive increases an account, negative decreases it.
- Detailed rules: `docs/architecture.md` §10 and §12.

## Conventions and gotchas

- TypeScript is strict; alias `@/*` maps to `src/*`.
- Expo SDK 58 pins React Native 0.88 and React 19.3. Verify Expo APIs against `https://docs.expo.dev/versions/v58.0.0/` and `https://docs.expo.dev/llms.txt`; do not answer from memory.
- Do not create or hand-edit `ios/` or `android/`; they are generated (CNG). Configure native behavior in `app.json` and config plugins.
- Add feature dependencies only when needed, via `npx expo install`. Installed for features: `react-native-svg` (charts are hand-drawn), `@react-native-community/datetimepicker`, `@react-navigation/drawer`, `lucide-react-native`, `expo-file-system`, `expo-sharing`, `expo-document-picker` (backup), `expo-notifications` (local reminder notifications only; never request push tokens), `react-native-android-widget` (home-screen balance widget; its config plugin is in `app.json`). No chart, state, form, or test libraries.
- `npm run reset-project` is stale (`scripts/reset-project.js` was removed); do not run it.
- `app.json`: `android.package` is `com.rafael.remoney` (permanent — changing it makes a different app and loses on-device data), `versionCode` must increase on every installed build, `allowBackup: false` (ADR-016).
