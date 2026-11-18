import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Muted, SegmentedControl, TextField } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { SelectField } from "@/shared/components/Pickers";
import {
  describeRule,
  END_OF_MONTH,
  MAX_INTERVAL,
  MONTH_NAMES,
  type RecurrenceCycle,
  WEEKDAY_NAMES,
} from "@/shared/lib/recurrence";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

export interface RepeatValue {
  cycle: RecurrenceCycle | null;
  intervalText: string;
  weekday: number | null;
  monthDay: number | null;
  month: number | null;
  endDate: string | null;
}

const UNIT: Record<RecurrenceCycle, string> = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };

export function parseInterval(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= 1 && value <= MAX_INTERVAL ? value : null;
}

export function isRepeatValid(value: RepeatValue): boolean {
  if (value.cycle === null || parseInterval(value.intervalText) === null) return false;
  if (value.cycle === "weekly") return value.weekday !== null;
  if (value.cycle === "monthly") return value.monthDay !== null;
  if (value.cycle === "yearly") return value.monthDay !== null && value.month !== null;
  return true;
}

const ordinal = (day: number) => {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  return `${day}${["th", "st", "nd", "rd"][day % 10] ?? "th"}`;
};

/** Days 1..max plus "End of month". */
const dayOptions = (max: number) => [
  ...Array.from({ length: max }, (_, index) => ({ value: index + 1, label: ordinal(index + 1) })),
  { value: END_OF_MONTH, label: "End of month (last day)" },
];

/**
 * The required schedule (owner rules 2026-11-18): Daily / Weekly (weekday) /
 * Monthly (day or end of month) / Yearly (month + day or end of month), every N.
 */
export function RepeatFields({ value, onChange }: { value: RepeatValue; onChange: (value: RepeatValue) => void }) {
  const { colors } = useAppTheme();
  const { firstDayOfWeek } = useSettings();
  const interval = parseInterval(value.intervalText);
  const weekOrder = firstDayOfWeek === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const set = (patch: Partial<RepeatValue>) => onChange({ ...value, ...patch });
  // Feb allows 29 (leap years); shorter years fall back to the last day.
  const maxDayInMonth = value.month ? new Date(2024, value.month, 0).getDate() : 31;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[styles.label, { color: colors.textMuted }]}>
        Repeats <Text style={{ color: colors.expense }}>*</Text>
      </Text>
      <SegmentedControl<RecurrenceCycle | "">
        options={[
          { value: "daily", label: "Daily" },
          { value: "weekly", label: "Weekly" },
          { value: "monthly", label: "Monthly" },
          { value: "yearly", label: "Yearly" },
        ]}
        value={value.cycle ?? ""}
        onChange={(cycle) => set({ cycle: cycle === "" ? null : cycle })}
      />
      {value.cycle === null ? <Muted style={{ color: colors.warning }}>Choose how often it repeats.</Muted> : null}

      {value.cycle ? (
        <TextField
          label={`Every how many ${UNIT[value.cycle]}s?`}
          value={value.intervalText}
          onChangeText={(text) => set({ intervalText: text.replace(/[^0-9]/g, "") })}
          keyboardType="number-pad"
          maxLength={3}
          placeholder="1"
          error={value.intervalText !== "" && interval === null ? `Enter 1 to ${MAX_INTERVAL}.` : null}
        />
      ) : null}

      {value.cycle === "weekly" ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={[styles.label, { color: colors.textMuted }]}>On</Text>
          <View style={styles.chips}>
            {weekOrder.map((day) => {
              const active = value.weekday === day;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={WEEKDAY_NAMES[day]}
                  onPress={() => set({ weekday: day })}
                  style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}
                >
                  <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: "700" }}>
                    {WEEKDAY_NAMES[day].slice(0, 3)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {value.cycle === "monthly" ? (
        <SelectField
          label="Day of the month"
          value={value.monthDay}
          options={dayOptions(31)}
          onChange={(monthDay) => set({ monthDay })}
          placeholder="Choose a day"
        />
      ) : null}

      {value.cycle === "yearly" ? (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Month"
              value={value.month}
              options={MONTH_NAMES.map((name, index) => ({ value: index + 1, label: name }))}
              onChange={(month) => set({ month })}
              placeholder="Choose"
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Day"
              value={value.monthDay}
              options={dayOptions(maxDayInMonth)}
              onChange={(monthDay) => set({ monthDay })}
              placeholder="Choose"
            />
          </View>
        </View>
      ) : null}

      {(value.cycle === "monthly" || value.cycle === "yearly") && value.monthDay !== null && value.monthDay >= 29 ? (
        <Muted>In months without the {ordinal(value.monthDay)}, the last day of the month is used.</Muted>
      ) : null}

      {isRepeatValid(value) && value.cycle ? (
        <Text style={[styles.summary, { color: colors.primary }]}>
          {describeRule({
            cycle: value.cycle,
            interval: interval ?? 1,
            weekday: value.weekday,
            monthDay: value.monthDay,
            month: value.month,
          })}
        </Text>
      ) : null}

      <DateField label="Ends on (optional)" value={value.endDate} onChange={(endDate) => set({ endDate })} optional />
      <Muted>
        The first one is the first matching day on or after the start date. Leave the end empty to repeat until you
        delete it. Due ones are added automatically when you open the app.
      </Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: font.small, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: { minWidth: 44, minHeight: 40, paddingHorizontal: spacing.sm, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: spacing.sm },
  summary: { fontSize: font.body, fontWeight: "700" },
});
