import { UpdateHistoryScreen } from "@/features/settings/components/UpdateHistoryScreen";
import { Screen } from "@/shared/components/Screen";

export default function UpdateHistoryRoute() {
  return (
    <Screen>
      <UpdateHistoryScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
