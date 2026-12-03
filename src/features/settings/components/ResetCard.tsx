import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { Button, ErrorText, Muted, TextField } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useExportJsonBackup } from "../hooks/useBackup";
import { useResetData, useResetPreview } from "../hooks/useReset";
import { RESET_CONFIRMATION, type ResetMode } from "../services/resetService";

/** Confirmation card for starting over. Requires typing RESET; offers a backup first. */
export function ResetCard({ mode }: { mode: ResetMode }) {
  const { colors } = useAppTheme();
  const { data: counts } = useResetPreview();
  const reset = useResetData();
  const backup = useExportJsonBackup();
  const [confirmation, setConfirmation] = useState("");
  const everything = mode === "everything";
  const confirmed = confirmation.trim().toUpperCase() === RESET_CONFIRMATION;

  const run = async () => {
    const result = await reset.mutate(mode, confirmation);
    if (!result.ok) return;
    router.dismissAll();
    router.replace("/records");
    Alert.alert(
      everything ? "Everything was reset" : "Records were reset",
      everything
        ? "RE-Money is back to a fresh start."
        : "Your accounts and categories are still here, and every account is at 0.",
    );
  };

  const line = (label: string, value: number | undefined) => (
    <Text style={{ color: colors.text, fontSize: font.body }}>
      • {value ?? 0} {label}
    </Text>
  );

  return (
    <FloatingCard
      title={everything ? "Reset everything" : "Reset records only"}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button
            label={everything ? "Erase everything" : "Erase records"}
            variant="danger"
            disabled={!confirmed}
            loading={reset.pending}
            onPress={() => void run()}
          />
        </>
      }
    >
      <Text style={[styles.heading, { color: colors.expense }]}>
        {everything
          ? "This can't be undone."
          : "You can undo this for 2 days in Recently deleted. After that, it's permanent."}
      </Text>
      <View style={styles.list}>
        <Muted>Will be erased:</Muted>
        {everything ? line("accounts", counts?.accounts) : null}
        {everything ? line("categories (and subcategories)", counts?.categories) : null}
        {line("records (income, expense, transfers, payments)", counts?.transactions)}
        {line("monthly budgets", counts?.budgets)}
        {line("debts", counts?.debts)}
        {line("credits", counts?.credits)}
        {line("savings goals", counts?.savingsGoals)}
        {everything ? line("recurrences", counts?.recurrences) : null}
        {everything ? (
          <Text style={{ color: colors.text, fontSize: font.body }}>• settings (currency, theme, region)</Text>
        ) : null}
      </View>
      {everything ? (
        <Muted>The app will be like a fresh install, and the tutorial opens again.</Muted>
      ) : (
        <Muted>
          Kept: your {counts?.accounts ?? 0} accounts, {counts?.categories ?? 0} categories,{" "}
          {counts?.recurrences ?? 0} recurrences (they continue from their next date), and your settings. Every
          account&apos;s starting amount is set to 0, so all balances start at 0.
        </Muted>
      )}
      <Button
        label="Export a backup first"
        variant="secondary"
        loading={backup.pending}
        onPress={() => void backup.mutate()}
      />
      <TextField
        label={`Type ${RESET_CONFIRMATION} to confirm`}
        value={confirmation}
        onChangeText={setConfirmation}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder={RESET_CONFIRMATION}
      />
      <ErrorText message={reset.error ?? backup.error} />
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: font.body, fontWeight: "800" },
  list: { gap: spacing.xs },
});
