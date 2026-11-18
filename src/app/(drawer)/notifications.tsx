import { NotificationsScreen } from "@/features/notifications/components/NotificationsScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function NotificationsRoute() {
  return (
    <Screen>
      <AppHeader subtitle="Notifications" />
      <NotificationsScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
