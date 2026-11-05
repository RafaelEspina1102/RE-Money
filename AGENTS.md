# RE-Money — agent notes

## Project

- Offline-first Android budgeting app. Expo SDK 58 / React Native 0.88 / React 19.3 / TypeScript / Expo Router / expo-sqlite + Drizzle. Target Android 13. No backend, API, auth, cloud DB, or network calls in core features.
- Read `docs/architecture.md` before feature work; §10 (ledger) and §12 (integrity) are binding. Product spec: `docs/Android-Budget-App.md`.
- Early stage: M0 foundation. Do not assume features exist. As of writing: `src/app` has a bare Stack; `src/db/migrate.ts` and `seed.ts` are empty; only `app_settings` exists in the schema. Inspect `src/` before changing behavior.

## Commands

- npm is the package manager (`package-lock.json`); there is no bun lock.
- `npx expo install <pkg>` for Expo/RN packages. Do not `npm install` them directly.
- `npm run lint`
- `npx tsc --noEmit` (there is no `typecheck` script yet)
- `npm run start` / `npm run android` start the Metro dev server, not a native build.
- `npx expo run:android` creates a development build on a device/emulator.
- `npx expo-doctor`
- `npx drizzle-kit generate` / `npx drizzle-kit check`
- No Jest/test script is configured yet; do not claim tests pass.
- `example/` is a moved starter and is gitignored; do not edit it. If tsc reports errors there, exclude `example` in `tsconfig.json` (it is currently included by `**/*.ts`).
- Run lint and typecheck before declaring a task done.

## Architecture boundaries

- Routes live in `src/app/`. The architecture document's `app/` path means `src/app/` in this repository.
- Dependency direction: presentation → hooks → services → repositories → `src/db`. No SQL/Drizzle in components or hooks; no business rules in components.
- `src/db/client.ts` is the only SQLite/Drizzle connection. Keep `enableChangeListener: true` for live queries, the WAL/foreign_keys/busy_timeout PRAGMAs, and `withWriteLock` for writes.
- Schema source is `src/db/schema/index.ts`; `drizzle.config.ts` points there. Root `db/schema.ts` is a stale duplicate — edit the `src` file.
- Generated migrations live in `drizzle/`; never edit an applied migration. `.sql` bundling depends on `babel-plugin-inline-import` (`.sql`) and Metro's `sql` source extension.
- `initializeDatabase()` currently only sets PRAGMAs. Migrations and settings seeding are not wired yet; finish `migrate.ts`/`seed.ts` before assuming startup is complete.

## Financial rules

- Money is integer minor units (`*_minor`), never floats/REAL.
- Account balances and totals are derived from ledger entries. Never add stored balance, spent, or outstanding columns.
- All financial writes are atomic Drizzle transactions wrapped with `withWriteLock`.
- Transfers must not affect income, expense, or budget. Debt, credit, and savings movements belong in the separate Cash Flow analysis, not ordinary income/expense.
- Linked debt/credit/savings transactions cannot be deleted from Records; edit or delete them via the owning feature.
- Archive referenced accounts and categories instead of hard-deleting them. Signed entries: positive increases an account, negative decreases it.
- Detailed rules: `docs/architecture.md` §10 and §12.

## Conventions and gotchas

- TypeScript is strict; alias `@/*` maps to `src/*`.
- Expo SDK 58 pins React Native 0.88 and React 19.3. Verify Expo APIs against `https://docs.expo.dev/versions/v58.0.0/` and `https://docs.expo.dev/llms.txt`; do not answer from memory.
- Do not create or hand-edit `ios/` or `android/`; they are generated (CNG). Configure native behavior in `app.json` and config plugins.
- Add feature dependencies only when needed, via `npx expo install`. No chart, state, form, or test libraries are configured yet.
- `npm run reset-project` is stale (`scripts/reset-project.js` was removed); do not run it.
- `app.json` currently has no `android.package`; add one before a native build if it is still missing.
