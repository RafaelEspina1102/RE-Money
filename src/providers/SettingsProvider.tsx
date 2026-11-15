import { createContext, type ReactNode, use } from "react";

import {
  type AppSettings,
  DEFAULT_SETTINGS,
  getSettings,
} from "@/features/settings/services/settingsService";
import { useLiveData } from "@/shared/hooks/useLiveData";
import type { CurrencyFormat } from "@/shared/lib/money";
import { AppThemeProvider } from "@/shared/theme/theme";

const SettingsContext = createContext<AppSettings>(DEFAULT_SETTINGS);

/** Loads `app_settings` and re-reads it whenever settings change. Also provides the theme. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { data } = useLiveData(getSettings, []);
  const settings = data ?? DEFAULT_SETTINGS;
  return (
    <SettingsContext value={settings}>
      <AppThemeProvider preference={settings.theme}>{children}</AppThemeProvider>
    </SettingsContext>
  );
}

export function useSettings(): AppSettings {
  return use(SettingsContext);
}

export function useCurrency(): CurrencyFormat {
  return use(SettingsContext).currency;
}
