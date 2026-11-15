import { AllTimeSummaryHeader } from "@/features/accounts/components/AccountsScreen";
import { CategoriesScreen } from "@/features/categories/components/CategoriesScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function CategoriesRoute() {
  return (
    <Screen>
      <AppHeader />
      <AllTimeSummaryHeader />
      <CategoriesScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
