import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { PeriodSummaryHeader } from "@/features/transactions/components/PeriodSummaryHeader";
import { RecordsScreen } from "@/features/transactions/components/RecordsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecordsRoute() {
  const { data: accounts } = useAccountOptions();
  return (
    <Screen>
      <AppHeader />
      <PeriodSummaryHeader />
      <RecordsScreen hasAccounts={(accounts?.length ?? 0) > 0} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
