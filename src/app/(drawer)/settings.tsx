import { ExchangeRatesSection } from "@/features/exchangeRates/components/ExchangeRatesSection";
import { ReminderSettingsCard } from "@/features/notifications/components/ReminderSettingsCard";
import { SettingsScreen } from "@/features/settings/components/SettingsScreen";
import { TutorialSection } from "@/features/tutorial/components/TutorialSection";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function SettingsRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Settings" />
      <SettingsScreen
        exchangeRatesSection={<ExchangeRatesSection />}
        remindersSection={<ReminderSettingsCard />}
        tutorialSection={<TutorialSection />}
      />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
