import { AccountsScreen, AllTimeSummaryHeader } from "@/features/accounts/components/AccountsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function AccountsRoute() {
  return (
    <Screen>
      <AppHeader />
      <AllTimeSummaryHeader />
      <AccountsScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
