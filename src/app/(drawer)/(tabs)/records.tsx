import { useState } from "react";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { PeriodSummaryHeader } from "@/features/transactions/components/PeriodSummaryHeader";
import { RecordFilterBar } from "@/features/transactions/components/RecordFilterBar";
import { RecordsScreen } from "@/features/transactions/components/RecordsScreen";
import { NO_FILTER, type RecordFilter } from "@/features/transactions/services/recordsService";
import { TutorialLauncher } from "@/features/tutorial/components/TutorialLauncher";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecordsRoute() {
  const { data: accounts } = useAccountOptions();
  // Kept while the app is open (also across months); not saved.
  const [filter, setFilter] = useState<RecordFilter>(NO_FILTER);
  const hasAccounts = (accounts?.length ?? 0) > 0;
  return (
    <Screen>
      <TutorialLauncher />
      <AppHeader />
      <PeriodSummaryHeader filter={filter}>
        {hasAccounts ? <RecordFilterBar value={filter} onChange={setFilter} /> : null}
      </PeriodSummaryHeader>
      <RecordsScreen hasAccounts={hasAccounts} filter={filter} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
