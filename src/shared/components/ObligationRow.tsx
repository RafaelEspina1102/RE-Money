import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "./AppIcon";
import { Button } from "./controls";
import { MoneyText } from "./MoneyText";
import { ProgressBar } from "./ProgressBar";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

/**
 * One debt or credit, laid out like MoneyWallet's debt card: amount, progress
 * bar, "left to settle"/"Settled" (and any extra paid), deadline, and the Pay/Collect action.
 */
export function ObligationRow({
  icon,
  name,
  caption,
  totalMinor,
  paidMinor,
  outstandingMinor,
  dueDate,
  overdue,
  overpaidMinor = 0,
  tone,
  actionLabel,
  onAction,
  onPress,
}: {
  icon: string;
  name: string;
  caption: string;
  totalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  dueDate: string | null;
  overdue: boolean;
  /** Paid/collected beyond the amount. */
  overpaidMinor?: number;
  tone: "income" | "expense";
  actionLabel: string | null;
  onAction: () => void;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const settled = outstandingMinor === 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens details and payment history"
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border }]}
    >
      <View style={styles.top}>
        <IconBadge name={icon} color={tone === "expense" ? colors.expense : colors.income} size={40} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {name}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>{caption}</Text>
        </View>
        <MoneyText minor={totalMinor} tone={tone} sign="never" style={styles.amount} />
      </View>
      <ProgressBar
        ratio={totalMinor > 0 ? paidMinor / totalMinor : 0}
        color={tone === "expense" ? colors.expense : colors.income}
        label={`${name} settled`}
      />
      <View style={styles.bottom}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: settled ? colors.income : colors.text, fontSize: font.small, fontWeight: "700" }}>
            {settled ? "Settled" : "Left to settle: "}
            {settled ? null : <MoneyText minor={outstandingMinor} style={{ fontSize: font.small, fontWeight: "700" }} />}
          </Text>
          {overpaidMinor > 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              {tone === "expense" ? "Paid " : "Received "}
              <MoneyText minor={overpaidMinor} style={{ fontSize: font.small, fontWeight: "700" }} /> more than the amount
            </Text>
          ) : null}
          {dueDate ? (
            <Text style={{ color: overdue ? colors.expense : colors.textMuted, fontSize: font.small }}>
              {overdue ? "Past deadline since " : "Deadline "}
              {formatLocalDate(dueDate, currency.locale)}
            </Text>
          ) : null}
        </View>
        {actionLabel && !settled ? <Button label={actionLabel} variant="secondary" onPress={onAction} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  name: { fontSize: font.body, fontWeight: "700" },
  amount: { fontSize: font.title, fontWeight: "800" },
  bottom: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
