import { useLocalSearchParams } from "expo-router";

import { ArchivedAccountsList } from "@/features/accounts/components/AccountsScreen";
import { ArchivedCategoriesList } from "@/features/categories/components/CategoriesScreen";
import { RecentlyDeletedScreen } from "@/features/trash/components/RecentlyDeletedScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecentlyDeletedRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return (
    <Screen>
      <AppHeader subtitle="Recently deleted" />
      <RecentlyDeletedScreen
        initialTab={tab === "archived" ? "archived" : "deleted"}
        archivedSection={
          <>
            <ArchivedAccountsList />
            <ArchivedCategoriesList />
          </>
        }
      />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
