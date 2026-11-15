import { Text, View } from "react-native";

import { Muted, SegmentedControl, TextField } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { MAX_INTERVAL_DAYS, type RecurrenceFrequency } from "@/shared/lib/recurrence";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

export interface RepeatValue {
  frequency: RecurrenceFrequency | null;
  intervalText: string;
  endDate: string | null;
}

export function parseInterval(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= 1 && value <= MAX_INTERVAL_DAYS ? value : null;
}

export function isRepeatValid(value: RepeatValue): boolean {
  if (value.frequency === null) return false;
  return value.frequency !== "days" || parseInterval(value.intervalText) !== null;
}

/** The required schedule: every N days, monthly, or yearly; optional end date. */
export function RepeatFields({ value, onChange }: { value: RepeatValue; onChange: (value: RepeatValue) => void }) {
  const { colors } = useAppTheme();
  const intervalInvalid = value.frequency === "days" && value.intervalText !== "" && parseInterval(value.intervalText) === null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: "600" }}>
        Repeats <Text style={{ color: colors.expense }}>*</Text>
      </Text>
      <SegmentedControl<RecurrenceFrequency | "">
        options={[
          { value: "days", label: "Every N days" },
          { value: "monthly", label: "Monthly" },
          { value: "yearly", label: "Yearly" },
        ]}
        value={value.frequency ?? ""}
        onChange={(frequency) => onChange({ ...value, frequency: frequency === "" ? null : frequency })}
      />
      {value.frequency === null ? <Muted style={{ color: colors.warning }}>Choose how often it repeats.</Muted> : null}
      {value.frequency === "days" ? (
        <TextField
          label="Every how many days?"
          value={value.intervalText}
          onChangeText={(text) => onChange({ ...value, intervalText: text.replace(/[^0-9]/g, "") })}
          keyboardType="number-pad"
          placeholder="e.g. 14"
          maxLength={4}
          error={intervalInvalid ? `Enter 1 to ${MAX_INTERVAL_DAYS}.` : null}
        />
      ) : null}
      {value.frequency === "monthly" ? (
        <Muted>Same day every month as the first occurrence. If that day doesn&apos;t exist (e.g. the 31st), the last day of the month is used.</Muted>
      ) : null}
      {value.frequency === "yearly" ? <Muted>Same date every year as the first occurrence (Feb 29 → Feb 28).</Muted> : null}
      <DateField label="Ends on (optional)" value={value.endDate} onChange={(endDate) => onChange({ ...value, endDate })} optional />
      <Muted>Leave empty to repeat until you delete it. Due transactions are added automatically when you open the app.</Muted>
    </View>
  );
}
