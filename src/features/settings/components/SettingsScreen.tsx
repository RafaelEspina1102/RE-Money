import { router } from "expo-router";
import { useState } from "react";
import { Platform, ScrollView, StyleSheet, Text } from "react-native";

import { WidgetSection } from "@/features/widgets/components/WidgetSection";
import { useSettings } from "@/providers/SettingsProvider";
import { Button, Card, CollapsibleSection, ErrorText, Muted, SegmentedControl, TextField } from "@/shared/components/controls";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { SelectField } from "@/shared/components/Pickers";

import { useUpdateSettings } from "../hooks/useSettingsMutations";
import { type FirstDayOfWeek, LOCALE_OPTIONS, type ThemePreference } from "../services/settingsService";
import { BackupSection } from "./BackupSection";
import { ReloadSection } from "./ReloadSection";

/**
 * `exchangeRatesSection`, `remindersSection` and `tutorialSection` come from their features, composed by the route.
 * Every section starts collapsed (owner request 2026-11-21); tap a header to open it.
 */
export function SettingsScreen({
  exchangeRatesSection,
  remindersSection,
  tutorialSection,
}: {
  exchangeRatesSection?: React.ReactNode;
  remindersSection?: React.ReactNode;
  tutorialSection?: React.ReactNode;
}) {
  const settings = useSettings();
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const save = useUpdateSettings();
  const [code, setCode] = useState(settings.currency.code);
  const [symbol, setSymbol] = useState(settings.currency.symbol);
  const [saved, setSaved] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.list}>
      <CollapsibleSection title="Currency" summary={`${settings.currency.code} · ${formatMoney(123456)}`}>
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
      </CollapsibleSection>
      <CollapsibleSection title="Language and region" summary="Number and date format, first day of week">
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
      </CollapsibleSection>
      <CollapsibleSection title="Appearance" summary="Light, dark or follow the phone">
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
      </CollapsibleSection>
      <CollapsibleSection title="Reminders" summary="When to remind you, phone notifications">
        {remindersSection}
      </CollapsibleSection>
      {Platform.OS === "android" ? (
        <CollapsibleSection title="Home-screen widget" summary="Your balance and + Expense on the home screen">
          <WidgetSection />
        </CollapsibleSection>
      ) : null}
      <CollapsibleSection title="Exchange rates" summary="Rates for foreign-currency recurrences">
        {exchangeRatesSection}
      </CollapsibleSection>
      <CollapsibleSection title="Tutorial" summary="Learn how the app works, or restart the tutorial">
        {tutorialSection}
      </CollapsibleSection>
      <CollapsibleSection title="Backup and restore" summary="Export or restore your data">
        <BackupSection />
      </CollapsibleSection>
      <CollapsibleSection title="Reload" summary="Fix a screen that shows an error, without restarting">
        <ReloadSection />
      </CollapsibleSection>
      <CollapsibleSection title="Start over" summary="Reset records only, or everything">
        <Card style={styles.card}>
          <Muted>Restarting your budgeting? Export a backup first if you might want your old data later.</Muted>
          <Button
            label="Reset records only"
            variant="secondary"
            onPress={() => router.push({ pathname: "/reset", params: { mode: "records" } })}
          />
          <Muted>Keeps your accounts (set to 0; credit accounts keep their limit), categories and recurrences. Erases records, budgets, debts, credits and savings.</Muted>
          <Button
            label="Reset everything"
            variant="danger"
            onPress={() => router.push({ pathname: "/reset", params: { mode: "everything" } })}
          />
          <Muted>Erases all data and settings, like a fresh install.</Muted>
        </Card>
      </CollapsibleSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  card: { marginHorizontal: spacing.lg, gap: spacing.md },
});
