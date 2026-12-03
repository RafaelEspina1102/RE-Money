import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { TutorialScreen } from "@/features/tutorial/components/TutorialScreen";
import { findTopic } from "@/features/tutorial/content";

/** The first-run tutorial, or one of its topics with `topic`. */
export default function TutorialRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { data: accounts } = useAccountOptions();
  return <TutorialScreen topic={findTopic(topic)} hasAccounts={(accounts?.length ?? 0) > 0} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
