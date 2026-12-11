import { CalendarDays, CheckCheck, type LucideIcon, Tag, Trash2, Wallet, X } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

export type BulkAction = "delete" | "category" | "account" | "date";

const ACTIONS: { key: BulkAction; label: string; Icon: LucideIcon }[] = [
  { key: "delete", label: "Delete", Icon: Trash2 },
  { key: "category", label: "Category", Icon: Tag },
  { key: "account", label: "Account", Icon: Wallet },
  { key: "date", label: "Date", Icon: CalendarDays },
];

/**
 * Records selection mode: replaces the filter row while records are selected.
 * An action that can't apply to the selection stays tappable and explains why
 * (`blocked` holds the reason) instead of silently doing nothing.
 */
export function RecordSelectionBar({
  count,
  canSelectMore,
  blocked,
  busy,
  onAction,
  onSelectAll,
  onClose,
}: {
  count: number;
  /** Some listed records that can be selected aren't selected yet. */
  canSelectMore: boolean;
  blocked: Partial<Record<BulkAction, string>>;
  busy: boolean;
  onAction: (action: BulkAction) => void;
  onSelectAll: () => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop selecting"
          hitSlop={8}
          onPress={onClose}
          style={[styles.round, { backgroundColor: colors.surfaceAlt }]}
        >
          <X size={16} color={colors.text} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={[styles.count, { color: colors.text }]}>
          {count} selected
        </Text>
        {canSelectMore ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={onSelectAll}
            style={[styles.selectAll, { backgroundColor: colors.surfaceAlt }]}
          >
            <CheckCheck size={16} color={colors.text} />
            <Text style={[styles.selectAllText, { color: colors.text }]}>Select all</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.actions}>
        {ACTIONS.map(({ key, label, Icon }) => {
          const reason = blocked[key];
          const tint = key === "delete" ? colors.expense : colors.primary;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={key === "delete" ? `Delete ${count}` : `Change ${label.toLowerCase()} of ${count}`}
              accessibilityHint={reason}
              accessibilityState={{ disabled: !!reason || busy }}
              disabled={busy}
              onPress={() => onAction(key)}
              style={({ pressed }) => [
                styles.action,
                { backgroundColor: colors.surfaceAlt, opacity: reason || busy ? 0.45 : pressed ? 0.75 : 1 },
              ]}
            >
              <Icon size={18} color={tint} />
              <Text style={[styles.actionText, { color: colors.text }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  count: { flex: 1, fontSize: font.body, fontWeight: "800" },
  selectAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  selectAllText: { fontSize: font.small, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.sm },
  action: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  actionText: { fontSize: font.small, fontWeight: "700" },
});
