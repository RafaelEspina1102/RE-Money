import Constants from "expo-constants";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Muted } from "@/shared/components/controls";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { type ChangeType, UPDATE_HISTORY } from "../updateHistory";

const BADGE: Record<ChangeType, string> = { new: "New", improved: "Improved", fixed: "Fixed" };

/** Settings → Update history: changes per version/build, newest first. */
export function UpdateHistoryScreen() {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const installedBuild = Number(Constants.expoConfig?.android?.versionCode ?? 0);
  const badgeColor: Record<ChangeType, string> = { new: colors.primary, improved: colors.income, fixed: colors.warning };
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <Muted style={styles.intro}>
        Version {Constants.expoConfig?.version ?? "?"} · build {installedBuild || "?"} installed.
      </Muted>
      {UPDATE_HISTORY.map((entry) => (
        <View key={entry.build} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              Version {entry.version} · Build {entry.build}
            </Text>
            {entry.build === installedBuild ? (
              <Text style={[styles.installed, { color: colors.onPrimary, backgroundColor: colors.primary }]}>Installed</Text>
            ) : null}
          </View>
          <Muted>{entry.date ? formatLocalDate(entry.date, currency.locale) : "Not built yet"}</Muted>
          {entry.changes.map((change, index) => (
            <View key={index} style={styles.change}>
              <Text style={[styles.badge, { color: badgeColor[change.type], borderColor: badgeColor[change.type] }]}>
                {BADGE[change.type]}
              </Text>
              <Text style={[styles.text, { color: colors.text }]}>{change.text}</Text>
            </View>
          ))}
        </View>
      ))}
      <Muted style={styles.intro}>Build 1 was the first version installed.</Muted>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  intro: { textAlign: "center" },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { flex: 1, fontSize: font.title, fontWeight: "800" },
  installed: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: "hidden" },
  change: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  badge: { fontSize: 11, fontWeight: "800", borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1, marginTop: 2, minWidth: 64, textAlign: "center" },
  text: { flex: 1, fontSize: font.body },
});
