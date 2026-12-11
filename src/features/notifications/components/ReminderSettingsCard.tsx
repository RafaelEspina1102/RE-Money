import { Minus, Plus } from "lucide-react-native";
import { Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, Card, ErrorText, Muted, SwitchRow } from "@/shared/components/controls";
import { SelectField } from "@/shared/components/Pickers";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import {
  BACKUP_INTERVALS,
  DEFAULT_SETTINGS,
  MAX_REMINDER_DAYS,
  type ReminderKind,
} from "../../settings/services/settingsService";
import { usePhonePermission, useUpdateReminderSettings } from "../hooks/useReminders";

const KINDS: { kind: ReminderKind; label: string; what: string }[] = [
  { kind: "debt", label: "Debts", what: "the deadline" },
  { kind: "credit", label: "Credits", what: "the deadline" },
  { kind: "savings", label: "Savings goals", what: "the target date" },
  { kind: "recurrence", label: "Recurrences", what: "the next repeat" },
];

function describe(days: number, what: string): string {
  if (days === 0) return `On the day of ${what}`;
  return `${days} ${days === 1 ? "day" : "days"} before ${what}`;
}

function DaysRow({
  label,
  what,
  value,
  defaultDays,
  onChange,
}: {
  label: string;
  what: string;
  value: number | null;
  defaultDays: number;
  onChange: (value: number | null) => void;
}) {
  const { colors } = useAppTheme();
  const on = value !== null;
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>{label}</Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>{on ? describe(value, what) : "Off"}</Text>
        </View>
        <Switch
          value={on}
          onValueChange={(next) => onChange(next ? defaultDays : null)}
          accessibilityLabel={`${label} reminders`}
        />
      </View>
      {on ? (
        <View style={styles.stepper}>
          <StepButton
            label={`Fewer days for ${label}`}
            disabled={value <= 0}
            onPress={() => onChange(value - 1)}
            icon={<Minus size={18} color={colors.text} />}
          />
          <Text style={[styles.stepValue, { color: colors.text }]} accessibilityLiveRegion="polite">
            {value === 0 ? "On the day" : `${value} ${value === 1 ? "day" : "days"} before`}
          </Text>
          <StepButton
            label={`More days for ${label}`}
            disabled={value >= MAX_REMINDER_DAYS}
            onPress={() => onChange(value + 1)}
            icon={<Plus size={18} color={colors.text} />}
          />
        </View>
      ) : null}
    </View>
  );
}

function StepButton({ label, disabled, onPress, icon }: { label: string; disabled: boolean; onPress: () => void; icon: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: colors.surfaceAlt, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      {icon}
    </Pressable>
  );
}

/** How many days ahead each kind reminds, and whether reminders also go to the phone. */
export function ReminderSettingsCard() {
  const { reminders } = useSettings();
  const save = useUpdateReminderSettings();
  const { permission, request } = usePhonePermission();
  return (
    <Card style={styles.card}>
      <Muted>
        A reminder shows in Notifications (and on the phone) once the days left reach the number you set. Overdue debts and
        credits stay listed until they are settled.
      </Muted>
      {KINDS.map(({ kind, label, what }) => (
        <DaysRow
          key={kind}
          label={label}
          what={what}
          value={reminders.days[kind]}
          defaultDays={DEFAULT_SETTINGS.reminders.days[kind] ?? 3}
          onChange={(value) => void save.mutate({ days: { [kind]: value } })}
        />
      ))}
      <SelectField<number>
        label="Remind me to back up"
        value={reminders.backupEvery ?? 0}
        options={[
          { value: 0, label: "Off" },
          ...BACKUP_INTERVALS.map((days) => ({ value: days, label: `Every ${days} days after the last backup` })),
        ]}
        onChange={(value) => void save.mutate({ backupEvery: value ? value : null })}
      />
      <SwitchRow
        label="Phone notifications"
        description="Also notify on the phone at 9:00 AM on the reminder day."
        value={reminders.phone}
        onChange={(phone) => void save.mutate({ phone })}
      />
      {reminders.phone && permission === "denied" ? (
        <>
          <Muted>Notifications are turned off for RE-Money in Android settings.</Muted>
          <Button label="Open phone settings" variant="secondary" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
      {reminders.phone && permission === "undetermined" ? (
        <Button label="Allow notifications" variant="secondary" onPress={() => void request()} />
      ) : null}
      <ErrorText message={save.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, gap: spacing.md },
  row: { gap: spacing.sm },
  rowTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stepper: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stepButton: { width: 44, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  stepValue: { flex: 1, textAlign: "center", fontSize: font.body, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
