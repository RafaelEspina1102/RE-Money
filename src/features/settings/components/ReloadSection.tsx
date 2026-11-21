import { RotateCw } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button, Card, Muted } from "@/shared/components/controls";
import { reload, RELOAD_SECTIONS, type ReloadTarget } from "@/shared/lib/reload";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

const labelOf = (target: ReloadTarget) =>
  target === "everything" ? "Everything" : (RELOAD_SECTIONS.find((section) => section.id === target)?.label ?? target);

/**
 * Settings → Reload: re-reads a section's data and retries its screens if they
 * show "This screen ran into a problem". Never changes or deletes data.
 */
export function ReloadSection() {
  const { colors } = useAppTheme();
  const [pending, setPending] = useState<ReloadTarget | null>(null);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  const run = async (target: ReloadTarget) => {
    setPending(target);
    setMessage(null);
    try {
      const { failed } = await reload(target);
      setMessage(
        failed > 0
          ? { text: `${labelOf(target)} reloaded, but a background task failed. Try again later.`, failed: true }
          : { text: `${labelOf(target)} reloaded.`, failed: false },
      );
    } catch {
      setMessage({ text: `${labelOf(target)} couldn't be reloaded.`, failed: true });
    } finally {
      setPending(null);
    }
  };

  return (
    <Card style={styles.card}>
      <Muted>
        If a screen shows an error or looks out of date, reload it here. Reloading only reads your data again; nothing
        is changed or deleted.
      </Muted>
      <Button
        label="Reload everything"
        icon={<RotateCw size={18} color={colors.onPrimary} />}
        loading={pending === "everything"}
        disabled={pending !== null}
        onPress={() => void run("everything")}
      />
      {message ? (
        <Text accessibilityLiveRegion="polite" style={[styles.message, { color: message.failed ? colors.expense : colors.income }]}>
          {message.text}
        </Text>
      ) : null}
      <Text style={[styles.subtitle, { color: colors.textMuted }]}>OR ONE SECTION</Text>
      {RELOAD_SECTIONS.map((section) => (
        <View key={section.id} style={[styles.row, { borderColor: colors.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "600" }}>{section.label}</Text>
            {"description" in section ? <Muted>{section.description}</Muted> : null}
          </View>
          <Button
            label="Reload"
            variant="secondary"
            loading={pending === section.id}
            disabled={pending !== null}
            onPress={() => void run(section.id)}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, gap: spacing.md },
  message: { fontSize: font.small, fontWeight: "700" },
  subtitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, paddingTop: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
});
