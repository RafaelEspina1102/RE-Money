import { Drawer, type DrawerContentComponentProps } from "expo-router/drawer";
import { CalendarClock, HandCoins, Home, Info, PiggyBank, Repeat, Settings, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NotificationTapHandler } from "@/features/notifications/components/NotificationTapHandler";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

const ITEMS = [
  { route: "(tabs)", label: "Home", Icon: Home },
  { route: "debts", label: "Debt", Icon: HandCoins },
  { route: "upcoming", label: "Upcoming", Icon: CalendarClock },
  { route: "recurrences", label: "Recurrences", Icon: Repeat },
  { route: "savings", label: "Savings", Icon: PiggyBank },
  { route: "recently-deleted", label: "Recently deleted", Icon: Trash2 },
  { route: "settings", label: "Settings", Icon: Settings },
  { route: "about", label: "About", Icon: Info },
] as const;

function Sidebar({ state, navigation }: DrawerContentComponentProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const active = state.routes[state.index]?.name;
  return (
    <View style={[styles.sidebar, { backgroundColor: colors.surface, paddingTop: insets.top + spacing.lg }]}>
      <Text style={[styles.brand, { color: colors.text }]}>RE-Money</Text>
      <Text style={[styles.tagline, { color: colors.textMuted }]}>Offline budget · data stays on this phone</Text>
      {ITEMS.map(({ route, label, Icon }) => {
        const selected = active === route;
        return (
          <Pressable
            key={route}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              navigation.navigate(route);
              navigation.closeDrawer();
            }}
            style={[styles.item, selected && { backgroundColor: colors.surfaceAlt }]}
          >
            <Icon size={22} color={selected ? colors.primary : colors.text} />
            <Text style={[styles.itemText, { color: selected ? colors.primary : colors.text }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function DrawerLayout() {
  return (
    <>
      <NotificationTapHandler />
      <Drawer
        screenOptions={{ headerShown: false, drawerType: "front", swipeEdgeWidth: 32 }}
        drawerContent={(props) => <Sidebar {...props} />}
      >
        <Drawer.Screen name="(tabs)" options={{ title: "Home" }} />
        <Drawer.Screen name="debts" options={{ title: "Debt" }} />
        <Drawer.Screen name="upcoming" options={{ title: "Upcoming" }} />
        <Drawer.Screen name="recurrences" options={{ title: "Recurrences" }} />
        <Drawer.Screen name="savings" options={{ title: "Savings" }} />
        <Drawer.Screen name="recently-deleted" options={{ title: "Recently deleted" }} />
        <Drawer.Screen name="settings" options={{ title: "Settings" }} />
        <Drawer.Screen name="about" options={{ title: "About" }} />
        <Drawer.Screen name="notifications" options={{ title: "Notifications" }} />
      </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  sidebar: { flex: 1, paddingHorizontal: spacing.md, gap: spacing.xs },
  brand: { fontSize: font.huge, fontWeight: "800", paddingHorizontal: spacing.md },
  tagline: { fontSize: font.small, paddingHorizontal: spacing.md, marginBottom: spacing.lg },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  itemText: { fontSize: font.body, fontWeight: "700" },
});
