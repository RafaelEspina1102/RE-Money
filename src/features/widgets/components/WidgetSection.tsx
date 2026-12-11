import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useAddWidget, usePlacedWidgets } from "../hooks/useWidgets";

const MANUAL_STEPS =
  "Touch and hold an empty spot on your home screen, tap Widgets, then find RE-Money and drag Balance onto the screen.";

/** Settings → Home-screen widget: add one, and change what each placed widget shows. */
export function WidgetSection() {
  const { colors } = useAppTheme();
  const add = useAddWidget();
  const { widgets, loading } = usePlacedWidgets();
  const [manual, setManual] = useState(false);

  const addWidget = async () => {
    const result = await add.mutate();
    if (result.ok && !result.value) setManual(true);
  };

  return (
    <>
      <Muted>
        Shows your Total balance, or the accounts you choose, with a + Expense button. It updates whenever you change
        something in the app. Turn on Hide amounts to keep your balances private.
      </Muted>
      <Button label="Add widget to home screen" variant="secondary" onPress={() => void addWidget()} loading={add.pending} />
      {manual ? <Muted>Your home screen can&apos;t add it from here. {MANUAL_STEPS}</Muted> : null}
      <ErrorText message={add.error} />
      {loading ? null : widgets.length === 0 ? (
        <Muted>No widget on your home screen yet.</Muted>
      ) : (
        widgets.map((widget, index) => (
          <View key={widget.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: font.body }}>Widget {index + 1}</Text>
              <Text numberOfLines={2} style={{ color: colors.textMuted, fontSize: font.small }}>
                {widget.label}
              </Text>
            </View>
            <Button
              label="Change"
              variant="ghost"
              onPress={() => router.push({ pathname: "/widget", params: { id: String(widget.id) } })}
            />
          </View>
        ))
      )}
      <Muted>You can also touch and hold a widget and tap its pencil to change it.</Muted>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
