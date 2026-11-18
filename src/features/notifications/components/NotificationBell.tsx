import { router, usePathname } from "expo-router";
import { Bell } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";

import { useAppTheme } from "@/shared/theme/theme";

import { useUnreadReminderCount } from "../hooks/useReminders";

/** Header bell; a red dot means there are reminders the user hasn't opened yet. */
export function NotificationBell() {
  const { colors } = useAppTheme();
  const unread = useUnreadReminderCount();
  const here = usePathname() === "/notifications";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
      accessibilityState={{ selected: here }}
      hitSlop={8}
      onPress={() => router.navigate("/notifications")}
      style={styles.button}
    >
      <Bell size={24} color={here ? colors.primary : colors.text} />
      {unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.expense, borderColor: colors.surface }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dot: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
});
