import { RecentlyDeletedScreen } from "@/features/trash/components/RecentlyDeletedScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function RecentlyDeletedRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Recently deleted" />
      <RecentlyDeletedScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
