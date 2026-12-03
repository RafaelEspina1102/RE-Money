import { router } from "expo-router";
import { RotateCcw } from "lucide-react-native";
import { StyleSheet } from "react-native";

import { Button, Card, ErrorText, Muted } from "@/shared/components/controls";
import { spacing, useAppTheme } from "@/shared/theme/theme";

import { useRestartTutorial } from "../hooks/useTutorial";
import { TopicList } from "./TopicList";

/** Settings → Tutorial: start it again from the first page, or open one topic. */
export function TutorialSection() {
  const { colors } = useAppTheme();
  const restart = useRestartTutorial();
  return (
    <Card style={styles.card}>
      <Muted>Restarting clears the checks below and opens the first page. Your records aren&apos;t changed.</Muted>
      <Button
        label="Restart tutorial"
        icon={<RotateCcw size={18} color={colors.onPrimary} />}
        loading={restart.pending}
        onPress={async () => {
          const result = await restart.mutate();
          if (result.ok) router.push("/tutorial");
        }}
      />
      <ErrorText message={restart.error} />
      <Muted>Or open one topic:</Muted>
      <TopicList />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { marginHorizontal: spacing.lg, gap: spacing.md } });
