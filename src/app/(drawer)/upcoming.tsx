import { UpcomingScreen } from "@/features/upcoming/components/UpcomingScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function UpcomingRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Upcoming" />
      <UpcomingScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
