import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Muted } from "@/shared/components/controls";
import { formatLocalDate } from "@/shared/lib/dates";
import { formatMoney } from "@/shared/lib/money";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useConversionPreview, useCurrencyChoices } from "../hooks/useRecurrences";

/** Chips for the amount's currency plus a "≈ ₱…" preview at today's cached rate. */
export function CurrencyPicker({
  value,
  onChange,
  amountMinor,
}: {
  value: string | null;
  onChange: (code: string | null) => void;
  amountMinor: number | null;
}) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const { data: choices } = useCurrencyChoices();
  const { data: preview } = useConversionPreview(value, amountMinor);
  const selected = value ?? choices?.[0]?.code;
  const foreign = value !== null && value !== choices?.[0]?.code;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: "600" }}>Currency</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {(choices ?? []).map((choice) => {
          const active = choice.code === selected;
          return (
            <Pressable
              key={choice.code}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Currency ${choice.code}`}
              onPress={() => onChange(choice.isHome ? null : choice.code)}
              style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}
            >
              <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: "700", fontSize: font.small }}>
                {choice.code}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {foreign ? (
        preview ? (
          <Muted>
            {preview.homeMinor !== null ? `≈ ${formatMoney(preview.homeMinor, currency)} today · ` : ""}1 {value} ={" "}
            {preview.rateLabel} {preview.homeCode}
            {preview.approximate ? ` (last rate: ${formatLocalDate(preview.rateDate, currency.locale)})` : ""}. Each
            occurrence is converted at the rate on its own date.
          </Muted>
        ) : (
          <Muted style={{ color: colors.warning }}>
            No {value} rate downloaded yet. It is fetched when you&apos;re online, or you can enter one in Settings →
            Exchange rates.
          </Muted>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
  chip: { paddingHorizontal: spacing.md, minHeight: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
