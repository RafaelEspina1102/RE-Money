import { Trash2 } from "lucide-react-native";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { formatDateTime } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { Muted } from "./controls";
import { MoneyText, type MoneyTone } from "./MoneyText";

export interface HistoryItem {
  transactionId: number;
  label: string;
  amountMinor: number;
  tone: MoneyTone;
  accountName: string | null;
  occurredAt: number;
  note: string | null;
  /** Extra line under the date, e.g. how much of it counts as an expense. */
  detail?: string | null;
  deletable: boolean;
  /** Tapping the row opens its edit form. */
  editable?: boolean;
}

/** Linked transactions of a debt/credit/goal, each deletable from here only. */
export function MovementHistory({
  items,
  onDelete,
  onEdit,
}: {
  items: HistoryItem[];
  onDelete: (transactionId: number) => void;
  onEdit?: (item: HistoryItem) => void;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  if (items.length === 0) return <Muted>No movements yet.</Muted>;
  return (
    <View style={{ gap: spacing.xs }}>
      {items.map((item) => (
        <View key={item.transactionId} style={[styles.row, { borderColor: colors.border }]}>
          <Pressable
            style={{ flex: 1 }}
            disabled={!onEdit || item.editable === false}
            accessibilityRole="button"
            accessibilityHint="Edit this movement"
            onPress={() => onEdit?.(item)}
          >
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: font.body }}>{item.label}</Text>
            <Muted>
              {formatDateTime(item.occurredAt, currency.locale)}
              {item.accountName ? ` · ${item.accountName}` : " · no account"}
              {item.note ? ` · ${item.note}` : ""}
            </Muted>
            {item.detail ? <Muted>{item.detail}</Muted> : null}
            {onEdit && item.editable !== false ? <Muted style={{ color: colors.primary }}>Tap to edit</Muted> : null}
          </Pressable>
          <MoneyText minor={item.amountMinor} tone={item.tone} style={{ fontWeight: "700" }} />
          {item.deletable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${item.label}`}
              hitSlop={8}
              onPress={() =>
                Alert.alert("Delete this movement?", "The account balance will be restored.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Delete", style: "destructive", onPress: () => onDelete(item.transactionId) },
                ])
              }
            >
              <Trash2 size={18} color={colors.expense} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
