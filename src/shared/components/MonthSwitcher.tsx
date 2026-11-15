import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { formatPeriod } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

export function MonthSwitcher() {
  const { period, goToNextMonth, goToPreviousMonth } = usePeriod();
  const { currency } = useSettings();
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        onPress={goToPreviousMonth}
        hitSlop={8}
        style={styles.arrow}
      >
        <ChevronLeft size={24} color={colors.text} />
      </Pressable>
      <Text style={[styles.label, { color: colors.text }]} accessibilityRole="header">
        {formatPeriod(period, currency.locale)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next month"
        onPress={goToNextMonth}
        hitSlop={8}
        style={styles.arrow}
      >
        <ChevronRight size={24} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: spacing.xs },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  label: { fontSize: font.title, fontWeight: "700", minWidth: 170, textAlign: "center" },
});
