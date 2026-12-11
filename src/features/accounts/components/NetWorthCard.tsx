import { router } from "expo-router";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { MoneyText } from "@/shared/components/MoneyText";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { useNetWorth } from "../hooks/useAccounts";
import type { NetWorthPartKey } from "../services/netWorthService";

/** Where each line comes from; Accounts is this screen. */
const OPENS: Partial<Record<NetWorthPartKey, () => void>> = {
  savings: () => router.push("/savings"),
  owed: () => router.push("/debts"),
  debts: () => router.push("/debts"),
  credits: () => router.push({ pathname: "/debts", params: { tab: "credit" } }),
};

/** Accounts tab: what you have minus what you owe, with an optional breakdown. */
export function NetWorthCard() {
  const { colors } = useAppTheme();
  const { data } = useNetWorth();
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.textMuted }]}>NET WORTH</Text>
      <MoneyText
        minor={data.totalMinor}
        tone={data.totalMinor < 0 ? "expense" : "plain"}
        label="Net worth"
        style={styles.total}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        hitSlop={8}
        style={styles.toggle}
      >
        <Text style={[styles.toggleText, { color: colors.primary }]}>{open ? "Hide breakdown" : "Show breakdown"}</Text>
        <Chevron size={16} color={colors.primary} />
      </Pressable>
      {open ? (
        <View style={styles.parts}>
          {data.parts.map((part) => {
            const onPress = OPENS[part.key];
            return (
              <Pressable
                key={part.key}
                accessibilityRole={onPress ? "button" : "text"}
                disabled={!onPress}
                onPress={onPress}
                style={({ pressed }) => [styles.part, { backgroundColor: pressed ? colors.surfaceAlt : "transparent" }]}
              >
                <Text style={[styles.partLabel, { color: colors.text }]}>{part.label}</Text>
                <MoneyText
                  minor={part.signedMinor}
                  tone={part.signedMinor < 0 ? "expense" : "plain"}
                  sign={part.signedMinor === 0 ? "auto" : "always"}
                  label={part.label}
                  style={styles.partValue}
                />
                <View style={styles.chevron}>{onPress ? <ChevronRight size={16} color={colors.textMuted} /> : null}</View>
              </Pressable>
            );
          })}
          <Text style={[styles.note, { color: colors.textMuted }]}>
            Accounts is your Total balance. Credit accounts&apos; available credit isn&apos;t counted, and neither are archived
            accounts, debts, credits or goals.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    gap: spacing.xs,
  },
  label: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  total: { fontSize: font.huge, fontWeight: "800" },
  toggle: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 32 },
  toggleText: { fontSize: font.small, fontWeight: "700" },
  parts: { alignSelf: "stretch", gap: 2, paddingTop: spacing.xs },
  part: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  partLabel: { flex: 1, fontSize: font.body },
  partValue: { fontSize: font.body, fontWeight: "700" },
  chevron: { width: 16 },
  note: { fontSize: font.small, paddingTop: spacing.sm, paddingHorizontal: spacing.sm },
});
