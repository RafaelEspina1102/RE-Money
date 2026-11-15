import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { ErrorText, Muted, SwitchRow } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatPeriod } from "@/shared/lib/dates";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useCopyBudgets, useCopySources } from "../hooks/useBudgets";

/** Copy limits from any past (or future) month into the selected month. */
export function BudgetCopyCard() {
  const { period } = usePeriod();
  const { currency } = useSettings();
  const { colors } = useAppTheme();
  const { data } = useCopySources(period);
  const copy = useCopyBudgets();
  const [overwrite, setOverwrite] = useState(false);

  const run = (from: string) => {
    const go = async () => {
      const result = await copy.mutate(from, period, overwrite);
      if (result.ok) router.back();
    };
    if (data?.targetHasBudgets && overwrite) {
      Alert.alert(
        "Replace existing limits?",
        `Limits in ${formatPeriod(period, currency.locale)} for the same categories will be replaced.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Replace", style: "destructive", onPress: go },
        ],
      );
    } else {
      void go();
    }
  };

  return (
    <FloatingCard title="Copy budget">
      <Muted>Into {formatPeriod(period, currency.locale)}. Choose the month to copy from:</Muted>
      {data?.targetHasBudgets ? (
        <SwitchRow
          label="Replace limits that already exist"
          description="Off: only categories without a limit this month are filled in."
          value={overwrite}
          onChange={setOverwrite}
        />
      ) : null}
      {data?.sources.length ? (
        data.sources.map((source) => (
          <Pressable
            key={source.period}
            accessibilityRole="button"
            onPress={() => run(source.period)}
            disabled={copy.pending}
            style={({ pressed }) => [styles.option, { backgroundColor: pressed ? colors.border : colors.surfaceAlt }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>
                {formatPeriod(source.period, currency.locale)}
              </Text>
              <Muted>{source.count} categories</Muted>
            </View>
            <MoneyText minor={source.totalMinor} style={{ fontWeight: "700" }} />
          </Pressable>
        ))
      ) : (
        <Muted>No other month has budgets yet.</Muted>
      )}
      <ErrorText message={copy.error} />
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", padding: spacing.md, borderRadius: radius.md, minHeight: 56 },
});
