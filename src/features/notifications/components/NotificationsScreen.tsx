import { router, useFocusEffect } from "expo-router";
import { CalendarClock, ChevronDown, ChevronUp } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, SectionHeader } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useMarkRemindersSeen, useReminders } from "../hooks/useReminders";
import type { Reminder } from "../services/reminderService";
import { ReminderSettingsCard } from "./ReminderSettingsCard";

const KIND_LABEL: Record<Reminder["kind"], string> = {
  debt: "Debt",
  credit: "Credit",
  savings: "Savings",
  recurrence: "Recurrence",
  backup: "Backup",
};

function open(reminder: Reminder) {
  const id = String(reminder.id);
  if (reminder.kind === "debt" || reminder.kind === "credit") {
    router.push({ pathname: "/debt-detail", params: { kind: reminder.kind, id } });
  } else if (reminder.kind === "backup") {
    router.push("/settings");
  } else if (reminder.kind === "savings") {
    router.push({ pathname: "/savings-detail", params: { id } });
  } else {
    router.push({ pathname: "/recurrence", params: { id } });
  }
}

function ReminderRow({ reminder, isNew }: { reminder: Reminder; isNew: boolean }) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const urgent = reminder.overdue || reminder.daysLeft <= 1;
  const accent = reminder.overdue ? colors.expense : urgent ? colors.warning : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isNew ? "New. " : ""}${reminder.title}. ${reminder.detail}`}
      accessibilityHint="Opens it"
      onPress={() => open(reminder)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
          borderColor: reminder.overdue ? colors.expense : colors.border,
          borderLeftColor: accent,
        },
      ]}
    >
      <IconBadge name={reminder.icon} color={accent} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: "700" }}>{KIND_LABEL[reminder.kind].toUpperCase()}</Text>
        <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
          {reminder.title}
        </Text>
        <Text style={{ color: accent, fontSize: font.small, fontWeight: "700" }}>{reminder.detail}</Text>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>{formatLocalDate(reminder.date, currency.locale)}</Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
        {isNew ? (
          <View style={[styles.newPill, { backgroundColor: colors.expense }]}>
            <Text style={styles.newText}>NEW</Text>
          </View>
        ) : null}
        {reminder.kind === "backup" ? null : (
          <MoneyText minor={reminder.amountMinor} tone={reminder.tone} sign="never" style={styles.amount} />
        )}
      </View>
    </Pressable>
  );
}

/** Upcoming deadlines and target dates (reminders), plus the reminder settings. */
export function NotificationsScreen() {
  const { data: reminders } = useReminders();
  const markSeen = useMarkRemindersSeen();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [showSettings, setShowSettings] = useState(false);
  const keys = (reminders ?? []).map((reminder) => reminder.key).join("|");

  // Opening this screen clears the red dot; reminders that were unread keep a NEW pill while it's open.
  useFocusEffect(
    useCallback(() => {
      if (!reminders) return;
      const unread = reminders.filter((reminder) => reminder.unread).map((reminder) => reminder.key);
      if (unread.length) setFresh((previous) => new Set([...previous, ...unread]));
      void markSeen.mutate(reminders.map((reminder) => reminder.key));
      return () => setFresh(new Set());
      // `keys` captures which reminders are listed.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys]),
  );

  const { colors } = useAppTheme();
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <SectionHeader
        title="Coming up"
        right={
          <Button
            label="All upcoming"
            variant="ghost"
            icon={<CalendarClock size={18} color={colors.primary} />}
            onPress={() => router.push("/upcoming")}
          />
        }
      />
      {reminders?.length ? (
        reminders.map((reminder) => <ReminderRow key={reminder.key} reminder={reminder} isNew={fresh.has(reminder.key)} />)
      ) : (
        <EmptyState
          title="You're all caught up"
          message="Debts, credits, savings goals, recurrences and backup reminders show here when their date is getting close."
        />
      )}
      <SectionHeader
        title="Reminder settings"
        right={
          <Button
            label={showSettings ? "Hide" : "Show"}
            variant="ghost"
            icon={showSettings ? <ChevronUp size={18} color={colors.primary} /> : <ChevronDown size={18} color={colors.primary} />}
            onPress={() => setShowSettings(!showSettings)}
          />
        }
      />
      {showSettings ? <ReminderSettingsCard /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
  },
  title: { fontSize: font.body, fontWeight: "700" },
  amount: { fontSize: font.body, fontWeight: "800" },
  newPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  newText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
