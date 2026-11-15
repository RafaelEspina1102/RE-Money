import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { CalendarDays, Clock, X } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { formatLocalDate, formatTime, parseLocalDate, toLocalDate } from "@/shared/lib/dates";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

type Mode = "date" | "time";

/** Opens the native picker. Android uses the imperative dialog API. */
function usePicker() {
  const { firstDayOfWeek } = useSettings();
  const [inline, setInline] = useState<{ mode: Mode; value: Date; onSet: (date: Date) => void } | null>(null);
  const open = (mode: Mode, value: Date, onSet: (date: Date) => void) => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode,
        firstDayOfWeek,
        onChange: (event: DateTimePickerEvent, date?: Date) => {
          if (event.type === "set" && date) onSet(date);
        },
      });
    } else {
      setInline({ mode, value, onSet });
    }
  };
  const element = inline ? (
    <DateTimePicker
      value={inline.value}
      mode={inline.mode}
      onChange={(event: DateTimePickerEvent, date?: Date) => {
        if (date) inline.onSet(date);
        setInline(null);
      }}
    />
  ) : null;
  return { open, element };
}

/** Date + time of a movement, stored as epoch ms. */
export function DateTimeField({ value, onChange, label = "Date and time" }: { value: number; onChange: (value: number) => void; label?: string }) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const picker = usePicker();
  const current = new Date(value);
  const isFuture = toLocalDate(current) > toLocalDate(new Date());

  const setDate = (date: Date) => {
    const next = new Date(current);
    next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    onChange(next.getTime());
  };
  const setTime = (date: Date) => {
    const next = new Date(current);
    next.setHours(date.getHours(), date.getMinutes(), 0, 0);
    onChange(next.getTime());
  };

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Date ${formatLocalDate(toLocalDate(current), currency.locale)}. Change date`}
          onPress={() => picker.open("date", current, setDate)}
          style={[styles.chip, { backgroundColor: colors.surfaceAlt }]}
        >
          <CalendarDays size={18} color={colors.text} />
          <Text style={[styles.chipText, { color: colors.text }]}>
            {formatLocalDate(toLocalDate(current), currency.locale)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Time ${formatTime(value, currency.locale)}. Change time`}
          onPress={() => picker.open("time", current, setTime)}
          style={[styles.chip, { backgroundColor: colors.surfaceAlt }]}
        >
          <Clock size={18} color={colors.text} />
          <Text style={[styles.chipText, { color: colors.text }]}>{formatTime(value, currency.locale)}</Text>
        </Pressable>
      </View>
      {isFuture ? (
        <Text style={[styles.note, { color: colors.warning }]}>
          Future date: this won&apos;t change today&apos;s balance until that day.
        </Text>
      ) : null}
      {picker.element}
    </View>
  );
}

/** Optional calendar date (`YYYY-MM-DD`), e.g. an expiration date. */
export function DateField({
  label,
  value,
  onChange,
  optional,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  optional?: boolean;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const picker = usePicker();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ?? "not set"}. Change`}
          onPress={() =>
            picker.open("date", value ? parseLocalDate(value) : new Date(), (date) => onChange(toLocalDate(date)))
          }
          style={[styles.chip, styles.grow, { backgroundColor: colors.surfaceAlt }]}
        >
          <CalendarDays size={18} color={colors.text} />
          <Text style={[styles.chipText, { color: value ? colors.text : colors.textMuted }]}>
            {value ? formatLocalDate(value, currency.locale) : "Not set"}
          </Text>
        </Pressable>
        {optional && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            onPress={() => onChange(null)}
            style={[styles.clear, { backgroundColor: colors.surfaceAlt }]}
          >
            <X size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {picker.element}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { fontSize: font.small, fontWeight: "600" },
  row: { flexDirection: "row", gap: spacing.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  grow: { flex: 1 },
  chipText: { fontSize: font.body, fontWeight: "600" },
  clear: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  note: { fontSize: font.small },
});
