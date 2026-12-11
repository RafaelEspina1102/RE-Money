import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import type { WidgetConfigurationScreenProps } from "react-native-android-widget";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { DatabaseGate } from "@/providers/DatabaseGate";
import { SettingsProvider } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useSaveWidgetSetup, useWidgetConfig } from "../hooks/useWidgets";
import { configOf, draftOf, draftReady, NEW_DRAFT, type WidgetDraft, WidgetChoiceFields } from "./WidgetChoiceFields";

function Setup({ widgetInfo, setResult, renderWidget }: WidgetConfigurationScreenProps) {
  const { colors } = useAppTheme();
  const config = useWidgetConfig(widgetInfo.widgetId);
  const save = useSaveWidgetSetup();
  const [draft, setDraft] = useState<WidgetDraft | null>(null);
  const value = draft ?? (config.data ? draftOf(config.data) : NEW_DRAFT);

  const submit = async () => {
    const result = await save.mutate(widgetInfo, configOf(value));
    if (!result.ok) return;
    renderWidget(result.value);
    setResult("ok");
  };

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Balance widget</Text>
        <Muted>Choose what it shows. Its + Expense button opens the + screen.</Muted>
        <WidgetChoiceFields value={value} onChange={setDraft} />
        <ErrorText message={save.error} />
      </ScrollView>
      <View style={[styles.footer, { borderColor: colors.border }]}>
        <Button label="Cancel" variant="secondary" onPress={() => setResult("cancel")} style={styles.button} />
        <Button
          label="Save"
          onPress={() => void submit()}
          loading={save.pending}
          disabled={!draftReady(value)}
          style={styles.button}
        />
      </View>
    </SafeAreaView>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={styles.center}>
      <Text style={{ fontSize: font.body, textAlign: "center" }}>{text}</Text>
    </View>
  );
}

/**
 * Android's widget setup screen: opens when a Balance widget is added, or from the widget's
 * pencil (touch and hold it). Runs outside the app's router, so it brings its own providers.
 * Registered in `index.ts`.
 */
export function WidgetSetupScreen(props: WidgetConfigurationScreenProps) {
  return (
    <SafeAreaProvider>
      <DatabaseGate
        loading={
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        }
        failed={<Message text="RE-Money couldn't open its data. Open the app to fix it, then add the widget again." />}
      >
        <SettingsProvider>
          <Setup {...props} />
        </SettingsProvider>
      </DatabaseGate>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: font.large, fontWeight: "700" },
  footer: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  button: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
});
