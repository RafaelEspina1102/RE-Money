import { CreditsTab } from "@/features/credits/components/CreditsTab";
import { DebtScreen } from "@/features/debts/components/DebtScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function DebtsRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Debt" />
      <DebtScreen creditTab={<CreditsTab />} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
