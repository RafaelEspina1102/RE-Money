import { RecurrencesScreen } from "@/features/recurrences/components/RecurrencesScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecurrencesRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Recurrences" />
      <RecurrencesScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
