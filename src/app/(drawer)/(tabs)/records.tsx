import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { RecordsScreen } from "@/features/transactions/components/RecordsScreen";
import { TutorialLauncher } from "@/features/tutorial/components/TutorialLauncher";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecordsRoute() {
  const { data: accounts } = useAccountOptions();
  const hasAccounts = (accounts?.length ?? 0) > 0;
  return (
    <Screen>
      <TutorialLauncher />
      <AppHeader />
      {/* Header, filter, search, selection and list: they share the selection state. */}
      <RecordsScreen hasAccounts={hasAccounts} />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
