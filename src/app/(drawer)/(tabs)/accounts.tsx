import { useState } from "react";

import { AccountsScreen, AllTimeSummaryHeader } from "@/features/accounts/components/AccountsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function AccountsRoute() {
  // Accounts chosen for the total (empty = all). Kept while the app is open; not saved.
  const [accountIds, setAccountIds] = useState<number[]>([]);
  return (
    <Screen>
      <AppHeader />
      <AllTimeSummaryHeader accountFilter={{ value: accountIds, onChange: setAccountIds }} />
      <AccountsScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
