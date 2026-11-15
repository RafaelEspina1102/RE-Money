import { router } from "expo-router";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, Card, ErrorText, Muted, SwitchRow } from "@/shared/components/controls";
import { formatScaledRate } from "@/shared/lib/currency";
import { formatDateTime, formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useExchangeRateStatus, useSetOnlineRates, useUpdateRatesNow } from "../hooks/useExchangeRates";

const SOURCE_LABEL = { frankfurter: "Frankfurter", "exchangerate-api": "Exchange Rate API", manual: "entered by you" } as const;

/**
 * The only internet use in RE-Money: optional daily exchange rates for
 * foreign-currency recurrences. Only currency codes and dates are sent.
 */
export function ExchangeRatesSection() {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const { data } = useExchangeRateStatus();
  const setOnline = useSetOnlineRates();
  const update = useUpdateRatesNow();
  if (!data) return null;
  return (
    <Card style={styles.card}>
      <SwitchRow
        label="Download exchange rates"
        description="Uses the internet once a day, only for recurrences in another currency. Only currency codes and dates are sent; none of your data."
        value={data.online}
        onChange={(value) => void setOnline.mutate(value)}
      />
      <Muted>
        Last updated: {data.lastFetchAt ? formatDateTime(data.lastFetchAt, currency.locale) : "never"}
      </Muted>
      {data.currencies.length === 0 ? (
        <Muted>No recurrence uses another currency yet. Pick one in a recurrence&apos;s Currency field.</Muted>
      ) : (
        data.currencies.map((row) => (
          <View key={row.currency} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>
                1 {row.currency} = {row.latest ? `${formatScaledRate(row.latest.rateScaled)} ${data.home}` : "no rate yet"}
              </Text>
              {row.latest ? (
                <Muted>
                  {formatLocalDate(row.latest.rateDate, currency.locale)} · {SOURCE_LABEL[row.latest.source]}
                </Muted>
              ) : null}
            </View>
            <Button
              label="Set rate"
              variant="secondary"
              onPress={() => router.push({ pathname: "/exchange-rate", params: { currency: row.currency } })}
            />
          </View>
        ))
      )}
      {data.currencies.length > 0 ? (
        <Button
          label="Update now"
          variant="secondary"
          disabled={!data.online}
          loading={update.pending}
          onPress={() => void update.mutate()}
        />
      ) : null}
      <ErrorText message={setOnline.error ?? update.error} />
      <Muted>
        Rates are reference rates and can differ slightly from what your bank charges; edit a record to the charged
        amount if needed.
      </Muted>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL("https://frankfurter.dev")}>
        <Text style={[styles.link, { color: colors.primary }]}>Rates by Frankfurter</Text>
      </Pressable>
      {data.usesExchangeRateApi ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL("https://www.exchangerate-api.com")}>
          <Text style={[styles.link, { color: colors.primary }]}>Rates By Exchange Rate API</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  link: { fontSize: font.small, fontWeight: "700" },
});
