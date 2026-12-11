import { useLocalSearchParams } from "expo-router";

import { CreditsTab } from "@/features/credits/components/CreditsTab";
import { DebtScreen } from "@/features/debts/components/DebtScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function DebtsRoute() {
  // `?tab=credit` opens the Credit tab (Accounts → Net worth → Credit to pay).
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab = tab === "credit" ? "credit" : "debt";
  return (
    <Screen>
      <AppHeader subtitle="Debt" />
      <DebtScreen key={initialTab} initialTab={initialTab} creditTab={<CreditsTab />} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
