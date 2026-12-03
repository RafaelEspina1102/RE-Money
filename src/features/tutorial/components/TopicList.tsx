import { router } from "expo-router";
import { ChevronRight, CircleCheck } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Muted } from "@/shared/components/controls";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { TOPICS } from "../content";
import { useDoneTopics } from "../hooks/useTutorial";

/** Every tutorial topic, ticked once read to the end. Used on the last basics page and in Settings. */
export function TopicList() {
  const { colors } = useAppTheme();
  const { data: done } = useDoneTopics();
  return (
    <View style={styles.list}>
      {TOPICS.map(({ id, title, summary, Icon }) => {
        const read = done?.includes(id) ?? false;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${summary}${read ? ". Read" : ""}`}
            onPress={() => router.push({ pathname: "/tutorial", params: { topic: id } })}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border },
            ]}
          >
            <Icon size={22} color={colors.primary} />
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
              <Muted>{summary}</Muted>
            </View>
            {read ? <CircleCheck size={20} color={colors.income} /> : <ChevronRight size={20} color={colors.textMuted} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, alignSelf: "stretch" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: font.body, fontWeight: "700" },
});
