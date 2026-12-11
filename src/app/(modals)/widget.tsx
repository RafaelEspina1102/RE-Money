import { useLocalSearchParams } from "expo-router";

import { WidgetCard } from "@/features/widgets/components/WidgetCard";
import { useWidgetConfig } from "@/features/widgets/hooks/useWidgets";
import { EmptyState } from "@/shared/components/controls";
import { Screen } from "@/shared/components/Screen";

export default function WidgetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const widgetId = Number(id);
  const valid = Number.isSafeInteger(widgetId) && widgetId > 0;
  const config = useWidgetConfig(valid ? widgetId : 0);
  if (!valid) {
    return (
      <Screen>
        <EmptyState title="Widget not found" message="It may have been removed from the home screen." />
      </Screen>
    );
  }
  if (!config.data) return null;
  return <WidgetCard key={widgetId} widgetId={widgetId} initial={config.data} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
