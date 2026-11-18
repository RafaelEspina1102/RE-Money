import { AboutScreen } from "@/features/settings/components/AboutScreen";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";

export default function AboutRoute() {
  return (
    <Screen>
      <AppHeader subtitle="About" />
      <AboutScreen />
    </Screen>
  );
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
