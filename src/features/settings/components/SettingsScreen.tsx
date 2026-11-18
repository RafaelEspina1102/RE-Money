import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, Card, ErrorText, Muted, SectionHeader, SegmentedControl, TextField } from "@/shared/components/controls";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { SelectField } from "@/shared/components/Pickers";

import { useUpdateSettings } from "../hooks/useSettingsMutations";
import { type FirstDayOfWeek, LOCALE_OPTIONS, type ThemePreference } from "../services/settingsService";
import { BackupSection } from "./BackupSection";

/** `exchangeRatesSection` comes from the exchange-rates feature, composed by the route. */
export function SettingsScreen({ exchangeRatesSection }: { exchangeRatesSection?: React.ReactNode }) {
  const settings = useSettings();
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const save = useUpdateSettings();
  const [code, setCode] = useState(settings.currency.code);
  const [symbol, setSymbol] = useState(settings.currency.symbol);
  const [saved, setSaved] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.list}>
      <SectionHeader title="Currency" />
      <Card style={styles.card}>
        <TextField label="Currency code" value={code} onChangeText={(text) => { setCode(text); setSaved(false); }} autoCapitalize="characters" maxLength={3} />
        <TextField label="Symbol" value={symbol} onChangeText={(text) => { setSymbol(text); setSaved(false); }} maxLength={4} />
        <Muted>Changing the currency only changes how amounts are shown. Stored amounts are not converted.</Muted>
        <Muted>Preview: {formatMoney(123456)}</Muted>
        <Button
          label={saved ? "Saved" : "Save currency"}
          onPress={async () => {
            const result = await save.mutate({ currencyCode: code, currencySymbol: symbol });
            setSaved(result.ok);
          }}
          loading={save.pending}
        />
        <ErrorText message={save.error} />
      </Card>
      <SectionHeader title="Language and region" />
      <Card style={styles.card}>
        <SelectField
          label="Number and date format"
          value={settings.currency.locale}
          options={
            LOCALE_OPTIONS.some((option) => option.value === settings.currency.locale)
              ? [...LOCALE_OPTIONS]
              : [{ value: settings.currency.locale, label: `${settings.currency.locale} (device)` }, ...LOCALE_OPTIONS]
          }
          onChange={(locale) => locale && void save.mutate({ locale })}
        />
        <Muted>Today looks like: {new Date().toLocaleDateString(settings.currency.locale, { dateStyle: "full" } as Intl.DateTimeFormatOptions)}</Muted>
        <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: "600" }}>First day of week</Text>
        <SegmentedControl<"1" | "0">
          options={[
            { value: "1", label: "Monday" },
            { value: "0", label: "Sunday" },
          ]}
          value={String(settings.firstDayOfWeek) as "1" | "0"}
          onChange={(value) => void save.mutate({ firstDayOfWeek: Number(value) as FirstDayOfWeek })}
        />
        <Muted>Used by the calendar when picking dates. Months in Records and Budget are always calendar months.</Muted>
      </Card>
      <SectionHeader title="Appearance" />
      <Card style={styles.card}>
        <SegmentedControl<ThemePreference>
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          value={settings.theme}
          onChange={(theme) => void save.mutate({ theme })}
        />
      </Card>
      <SectionHeader title="Exchange rates" />
      {exchangeRatesSection}
      <SectionHeader title="Backup and restore" />
      <BackupSection />
      <SectionHeader title="Start over" />
      <Card style={styles.card}>
        <Muted>Restarting your budgeting? Export a backup first if you might want your old data later.</Muted>
        <Button
          label="Reset records only"
          variant="secondary"
          onPress={() => router.push({ pathname: "/reset", params: { mode: "records" } })}
        />
        <Muted>Keeps your accounts (set to 0), categories and recurrences. Erases records, budgets, debts, credits and savings.</Muted>
        <Button
          label="Reset everything"
          variant="danger"
          onPress={() => router.push({ pathname: "/reset", params: { mode: "everything" } })}
        />
        <Muted>Erases all data and settings, like a fresh install.</Muted>
      </Card>
      <SectionHeader title="About" />
      <Card style={styles.card}>
        <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>RE-Money</Text>
        <Muted>
          Everything is stored only on this phone in a local database. No account, no internet connection, and no data
          leaves the device. Uninstalling the app deletes the data.
        </Muted>
        <Button label="Update history" variant="secondary" onPress={() => router.push("/update-history")} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  card: { marginHorizontal: spacing.lg, gap: spacing.md },
});
