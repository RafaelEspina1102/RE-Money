import { ExchangeRatesSection } from "@/features/exchangeRates/components/ExchangeRatesSection";
import { SettingsScreen } from "@/features/settings/components/SettingsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function SettingsRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Settings" />
      <SettingsScreen exchangeRatesSection={<ExchangeRatesSection />} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
