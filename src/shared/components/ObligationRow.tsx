import { AlarmClock } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { useToday } from "@/shared/hooks/useToday";
import { dueStatus } from "@/shared/lib/reminders";
import { IconBadge } from "./AppIcon";
import { Button } from "./controls";
import { MoneyText } from "./MoneyText";
import { ProgressBar } from "./ProgressBar";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

/** A short side-to-side shake when `active` turns on (skipped when the phone asks for reduced motion). */
function useShake(active: boolean, trigger: string) {
  const [offset] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
        if (cancelled || reduce) return;
        const step = (toValue: number) => Animated.timing(offset, { toValue, duration: 55, useNativeDriver: true });
        Animated.sequence([step(-6), step(6), step(-5), step(5), step(-2), step(0)]).start();
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, trigger, offset]);
  return offset;
}

/** Appends an alpha byte to a `#RRGGBB` colour. */
const tint = (hex: string, alpha: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex);

/**
 * One debt or credit, laid out like MoneyWallet's debt card: amount, progress
 * bar, "left to settle"/"Settled" (and any extra paid), deadline, and the Pay/Collect action.
 * When the deadline is within `remindDays` (or past) and it isn't settled, the
 * card turns red, shows "Due in N days" and shakes once to get attention.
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
  remindDays = null,
  installment = null,
  watch = false,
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
  /** Reminder days for this kind (Settings → Reminders); null = off (then only overdue gets attention). */
  remindDays?: number | null;
  /** Installment plan: `dueDate` is then the next installment's date. */
  installment?: { count: number; paidCount: number; next: { dueMinor: number } | null } | null;
  /** Highlight it when the deadline is near or past (false for archived ones). */
  watch?: boolean;
  tone: "income" | "expense";
  actionLabel: string | null;
  onAction: () => void;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const settled = outstandingMinor === 0;
  const today = useToday();
  const status = settled ? null : dueStatus(dueDate, remindDays, today);
  const attention = watch && !!status?.attention;
  const shake = useShake(attention, status?.label ?? "");
  return (
    <Animated.View style={{ transform: [{ translateX: shake }] }}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={attention && status ? `${name}. ${status.label}` : undefined}
      accessibilityHint="Opens details and payment history"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        attention
          ? {
              backgroundColor: pressed ? tint(colors.expense, "33") : tint(colors.expense, "1A"),
              borderColor: colors.expense,
              borderWidth: 2,
            }
          : { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border },
      ]}
    >
      {attention && status ? (
        <View style={[styles.alert, { backgroundColor: colors.expense }]}>
          <AlarmClock size={14} color="#FFFFFF" />
          <Text style={styles.alertText}>{status.label}</Text>
        </View>
      ) : null}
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
              <MoneyText minor={overpaidMinor} style={{ fontSize: font.small, fontWeight: "700" }} /> more than the{" "}
              {installment ? "total" : "amount"}{" "}
              {tone === "expense" ? "(expense)" : "(income)"}
            </Text>
          ) : null}
          {installment && installment.next && dueDate && !settled ? (
            <Text style={{ color: overdue ? colors.expense : colors.textMuted, fontSize: font.small }}>
              Installment {installment.paidCount + 1} of {installment.count} ·{" "}
              <MoneyText minor={installment.next.dueMinor} style={{ fontSize: font.small }} />{" "}
              {overdue ? "past due since" : "due"} {formatLocalDate(dueDate, currency.locale)}
            </Text>
          ) : dueDate ? (
            <Text style={{ color: overdue ? colors.expense : colors.textMuted, fontSize: font.small }}>
              {overdue ? "Past deadline since " : "Deadline "}
              {formatLocalDate(dueDate, currency.locale)}
            </Text>
          ) : null}
        </View>
        {actionLabel && !settled ? (
          <Button label={actionLabel} variant={attention ? "danger" : "secondary"} onPress={onAction} />
        ) : null}
      </View>
    </Pressable>
    </Animated.View>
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
  alert: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  alertText: { color: "#FFFFFF", fontSize: font.small, fontWeight: "800" },
});
