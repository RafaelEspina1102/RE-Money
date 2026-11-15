import { BudgetScreen } from "@/features/budgets/components/BudgetScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function BudgetRoute() {
  return (
    <Screen>
      <AppHeader />
      <BudgetScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
