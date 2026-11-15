import type { DbExecutor } from "@/db/client";
import { appSettings } from "@/db/schema";

export function readAllSettings(ex: DbExecutor): Record<string, string> {
  const rows = ex.select().from(appSettings).all();
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function writeSetting(ex: DbExecutor, key: string, value: string): void {
  const now = new Date();
  ex.insert(appSettings)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: now } })
    .run();
}
