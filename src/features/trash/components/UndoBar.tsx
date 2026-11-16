import { RotateCcw } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useLatestUndoable, useRestoreFromTrash } from "../hooks/useTrash";
import { UNDO_WINDOW_MS } from "../services/trashService";

/**
 * Shows "<item> deleted · Undo" for a few seconds after any delete, app-wide.
 * It watches the bin for a newly added item, so delete code doesn't need to
 * know about it. Items stay restorable from Recently deleted for 2 days.
 */
export function UndoBar() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { data: item } = useLatestUndoable();
  const restore = useRestoreFromTrash();
  const [dismissedId, setDismissedId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Hide once the undo window has passed (the item stays in Recently deleted).
  useEffect(() => {
    if (!item) return;
    const timer = setTimeout(() => setDismissedId(item.id), Math.max(0, item.createdAt + UNDO_WINDOW_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [item]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  const visible = item && item.id !== dismissedId;
  if (!visible && !message && !restore.error) return null;

  const undo = async () => {
    if (!item) return;
    setDismissedId(item.id);
    const result = await restore.mutate(item.id);
    setMessage(result.ok ? "Restored." : null);
  };

  const text = visible
    ? `${item.title.replace(/ · .*/, "")} ${item.title.includes("archived") ? "" : "deleted"}`.trim()
    : (restore.error ?? message ?? "");

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 150 }]}>
      <View style={[styles.bar, { backgroundColor: colors.text }]} accessibilityLiveRegion="polite">
        <Text numberOfLines={2} style={[styles.text, { color: colors.background }]}>
          {text}
        </Text>
        {visible ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={() => void undo()} style={styles.action} hitSlop={8}>
            <RotateCcw size={16} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.primary }]}>Undo</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => { setMessage(null); restore.setError(null); }} hitSlop={8}>
            <Text style={[styles.actionText, { color: colors.primary }]}>OK</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: spacing.lg, right: spacing.lg, alignItems: "center" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    borderRadius: radius.md,
    alignSelf: "stretch",
    elevation: 8,
  },
  text: { flex: 1, fontSize: font.body, fontWeight: "600", paddingVertical: spacing.sm },
  action: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  actionText: { fontSize: font.body, fontWeight: "800" },
});
