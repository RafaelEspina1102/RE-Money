import { migrate } from "drizzle-orm/expo-sqlite/migrator";

import migrations from "../../drizzle/migrations";
import type { AppDatabase } from "./client";

/**
 * Applies all pending generated migrations.
 *
 * Drizzle owns the migration bookkeeping table (`__drizzle_migrations`), so
 * this is safe to call on every startup. Errors propagate to
 * `initializeDatabase()` so the app can show a recovery screen instead of
 * running against a partially migrated database.
 */
export async function runMigrations(database: AppDatabase): Promise<void> {
  await migrate(database, migrations);
}
