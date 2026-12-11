import { router } from "expo-router";
import { Alert, StyleSheet } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, Card, ErrorText, Muted } from "@/shared/components/controls";
import { spacing } from "@/shared/theme/theme";

import { formatLocalDate } from "@/shared/lib/dates";

import {
  useBackupStatus,
  useExportDatabaseFile,
  useExportJsonBackup,
  usePickBackup,
  useRestoreBackup,
} from "../hooks/useBackup";
import type { BackupSummary } from "../services/backupService";

function describe(summary: BackupSummary, locale: string): string {
  let when = "an unknown date";
  if (summary.exportedAt) {
    try {
      when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(summary.exportedAt));
    } catch {
      when = summary.exportedAt;
    }
  }
  return (
    `${summary.source === "sqlite" ? "Database file" : "Backup"} from ${when}:\n` +
    `${summary.accounts} accounts, ${summary.categories} categories, ${summary.transactions} records, ` +
    `${summary.budgets} budgets, ${summary.debts} debts, ${summary.credits} credits, ${summary.savingsGoals} savings goals, ` +
    `${summary.recurrences} recurrences.`
  );
}

/**
 * Local backup and restore (architecture §13.6). Files go through the Android
 * share sheet and file picker; the app never uploads anything.
 */
export function BackupSection() {
  const { currency } = useSettings();
  const exportJson = useExportJsonBackup();
  const exportDb = useExportDatabaseFile();
  const pick = usePickBackup();
  const restore = useRestoreBackup();
  const status = useBackupStatus().data;

  const startRestore = async () => {
    const picked = await pick.mutate();
    if (!picked.ok || !picked.value) return;
    const { envelope, summary } = picked.value;
    // Same warning as MoneyWallet: restoring replaces everything and can't be undone.
    Alert.alert(
      "Restore this backup?",
      `${describe(summary, currency.locale)}\n\nAll current data on this phone will be replaced. This can't be undone, so export a backup first if you might need it.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Replace my data",
          style: "destructive",
          onPress: async () => {
            const result = await restore.mutate(envelope);
            if (result.ok) Alert.alert("Backup restored", "Your data has been replaced with the backup.");
          },
        },
      ],
    );
  };

  return (
    <Card style={styles.card}>
      <Muted>
        RE-Money keeps everything on this phone only, and Android cloud backup is turned off. Export a backup regularly
        and keep it somewhere safe. Uninstalling the app deletes your data.
      </Muted>
      <Muted>
        {status?.lastBackupDate
          ? `Last backup: ${formatLocalDate(status.lastBackupDate, currency.locale)}.`
          : "No backup yet."}{" "}
        Change the reminder in Notifications → Reminder settings.
      </Muted>
      <Button label="Export backup (JSON)" onPress={() => void exportJson.mutate()} loading={exportJson.pending} />
      <Button
        label="Export database file (.db)"
        variant="secondary"
        onPress={() => void exportDb.mutate()}
        loading={exportDb.pending}
      />
      <Muted>JSON is recommended. The database file is an exact copy for advanced use; both can be restored.</Muted>
      <Button label="Export records (CSV)…" variant="secondary" onPress={() => router.push("/csv-export")} />
      <Button
        label="Restore from backup…"
        variant="danger"
        onPress={() => void startRestore()}
        loading={pick.pending || restore.pending}
      />
      <ErrorText message={exportJson.error ?? exportDb.error ?? pick.error ?? restore.error} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { marginHorizontal: spacing.lg, gap: spacing.md } });
