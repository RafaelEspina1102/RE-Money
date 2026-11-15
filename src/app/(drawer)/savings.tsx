import { SavingsScreen } from "@/features/savings/components/SavingsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function SavingsRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Savings" />
      <SavingsScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
