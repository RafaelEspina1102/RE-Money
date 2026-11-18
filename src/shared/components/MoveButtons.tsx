import { ChevronDown, ChevronUp } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";

import { radius, useAppTheme } from "@/shared/theme/theme";

/** ↑ / ↓ buttons used by the Arrange mode of Accounts and Categories. */
export function MoveButtons({
  label,
  canMoveUp,
  canMoveDown,
  onMove,
}: {
  label: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: "up" | "down") => void;
}) {
  const { colors } = useAppTheme();
  const button = (direction: "up" | "down", enabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Move ${label} ${direction}`}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => onMove(direction)}
      hitSlop={4}
      style={[styles.button, { backgroundColor: colors.surfaceAlt, opacity: enabled ? 1 : 0.3 }]}
    >
      {direction === "up" ? <ChevronUp size={20} color={colors.text} /> : <ChevronDown size={20} color={colors.text} />}
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {button("up", canMoveUp)}
      {button("down", canMoveDown)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  button: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
