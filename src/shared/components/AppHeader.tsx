import { useNavigation } from "expo-router";
import { Menu } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

/** The shared top bar: ☰ opens the sidebar, then "RE-Money"; the notification bell sits on the far right (architecture §6.7). */
export function AppHeader({
  title = "RE-Money",
  subtitle,
  right,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  return (
    <View
      style={[
        styles.bar,
        { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        hitSlop={8}
        // OPEN_DRAWER bubbles up to the drawer navigator from any nested screen.
        onPress={() => navigation.dispatch({ type: "OPEN_DRAWER" })}
        style={styles.menu}
      >
        <Menu size={24} color={colors.text} />
      </Pressable>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text> : null}
      <View style={styles.right}>
        {right}
        <NotificationBell />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menu: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: font.large, fontWeight: "800", marginLeft: spacing.xs, flex: 1 },
  subtitle: { fontSize: font.body, fontWeight: "700", marginRight: spacing.md },
  right: { flexDirection: "row", alignItems: "center" },
});
