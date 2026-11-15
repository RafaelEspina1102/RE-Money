import type { AppDatabase } from "./client";
import { appSettings } from "./schema";

interface DefaultSetting {
  key: string;
  value: string;
}

function getDefaultLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || "en-PH";
  } catch {
    return "en-PH";
  }
}

export function getDefaultSettings(): DefaultSetting[] {
  return [
    { key: "currency_code", value: "PHP" },
    { key: "currency_symbol", value: "₱" },
    { key: "currency_exponent", value: "2" },
    { key: "locale", value: getDefaultLocale() },
    { key: "theme", value: "system" },
    { key: "first_day_of_week", value: "1" },
    { key: "onboarding_complete", value: "false" },
    { key: "export_format_version", value: "1" },
  ];
}

/**
 * Ensures default settings exist without overwriting user changes.
 *
 * A single multi-row insert is atomic. `onConflictDoNothing` makes this
 * idempotent: missing keys are added, existing keys are left untouched.
 */
export async function seedSettings(database: AppDatabase): Promise<void> {
  const now = new Date();

  await database
    .insert(appSettings)
    .values(
      getDefaultSettings().map((setting) => ({
        ...setting,
        updatedAt: now,
      })),
    )
    .onConflictDoNothing({ target: appSettings.key });
}
