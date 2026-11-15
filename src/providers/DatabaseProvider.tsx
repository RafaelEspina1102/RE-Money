import * as SplashScreen from "expo-splash-screen";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { initializeDatabase } from "@/db/client";
import { MigrationError } from "@/db/migrate";
import { exportDatabaseFile } from "@/features/settings/services/backupService";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

type State =
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; error: unknown };

/**
 * Keeps the splash screen up while PRAGMAs, migrations and settings seeding run.
 * Renders a recovery screen instead of the app if initialization fails, so no
 * screen ever runs against a partially migrated database (architecture §13.2, §14.6).
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(() => {
        if (active) setState({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (__DEV__) console.error("Database initialization failed", error);
        if (active) setState({ status: "error", error });
      })
      .finally(() => {
        void SplashScreen.hideAsync().catch(() => undefined);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (state.status === "ready") return children;
  if (state.status === "loading") return <View style={styles.fill} />;

  return (
    <RecoveryScreen
      error={state.error}
      onRetry={() => {
        setState({ status: "loading" });
        setAttempt((value) => value + 1);
      }}
    />
  );
}

function RecoveryScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const migration = error instanceof MigrationError ? error : null;
  const errorId = migration?.errorId ?? `INIT-${error instanceof Error ? error.name : "UNKNOWN"}`;

  const exportFile = async () => {
    setExporting(true);
    setExportMessage(null);
    try {
      await exportDatabaseFile();
      setExportMessage("Database file exported. Keep it safe before reinstalling or updating.");
    } catch {
      setExportMessage("The database file couldn't be exported.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.center}>
      <Text style={styles.title}>RE-Money couldn&apos;t open its data</Text>
      {migration ? (
        <Text style={styles.body}>
          Updating your data from version {migration.fromVersion} to {migration.toVersion} failed at step{" "}
          {migration.failedTag}. The update was rolled back, so your data is unchanged.
        </Text>
      ) : (
        <Text style={styles.body}>Your data was not changed.</Text>
      )}
      <Text style={styles.body}>
        Export the database file first, then tap Retry. If it keeps failing, keep the exported file and install a
        fixed version of the app. Reinstalling erases local data.
      </Text>
      <Text style={styles.code} selectable>
        Error ID: {errorId}
      </Text>
      {__DEV__ ? (
        <Text style={styles.detail}>
          {error instanceof Error ? `${error.message}\n${String((error as { cause?: unknown }).cause ?? "")}` : String(error)}
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => void exportFile()} style={[styles.button, styles.secondary]} disabled={exporting}>
        {exporting ? <ActivityIndicator color="#1E6FD9" /> : <Text style={[styles.buttonText, styles.secondaryText]}>Export database file</Text>}
      </Pressable>
      {exportMessage ? <Text style={styles.body}>{exportMessage}</Text> : null}
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button}>
        <Text style={styles.buttonText}>Retry</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#F4F6F9" },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: "700", color: "#171A1F", textAlign: "center" },
  body: { fontSize: 15, color: "#5C6470", textAlign: "center" },
  code: { fontSize: 13, color: "#171A1F", fontWeight: "700" },
  detail: { fontSize: 12, color: "#C62828", textAlign: "center" },
  button: { backgroundColor: "#1E6FD9", paddingHorizontal: 28, paddingVertical: 12, borderRadius: 999, minWidth: 220, alignItems: "center" },
  secondary: { backgroundColor: "#E3ECFA" },
  buttonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  secondaryText: { color: "#1E6FD9" },
});
