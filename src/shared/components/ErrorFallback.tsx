import { type ErrorBoundaryProps, router, usePathname } from "expo-router";
import { AlertTriangle } from "lucide-react-native";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { getReloadSignal, reloadCovers, subscribeReloadSignal } from "@/shared/lib/reload";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { Button } from "./controls";

/**
 * Screen-level error boundary (architecture §14.5). Expo Router renders it in
 * place of a route that threw while rendering, so one broken screen doesn't take
 * down the app. No data is changed by a render error.
 */
export function ScreenErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { colors } = useAppTheme();
  useRetryOnReload(retry);
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.center}>
        <AlertTriangle size={40} color={colors.warning} />
        <Text style={[styles.title, { color: colors.text }]}>This screen ran into a problem</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          Your data is safe. Nothing was changed. Try again, or go back to Records. You can also reload this section
          from Settings → Reload.
        </Text>
        {__DEV__ ? <Text style={[styles.detail, { color: colors.expense }]}>{error.message}</Text> : null}
        <View style={styles.actions}>
          <Button label="Try again" onPress={() => void retry()} />
          <Button
            label={router.canGoBack() ? "Go back" : "Open Records"}
            variant="secondary"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/records"))}
          />
        </View>
      </ScrollView>
    </View>
  );
}

/** Settings → Reload of this screen's section (or everything) retries it. */
function useRetryOnReload(retry: () => Promise<void>) {
  const pathname = usePathname();
  const signal = useSyncExternalStore(subscribeReloadSignal, getReloadSignal);
  // Only reloads requested after this error screen appeared count.
  const seen = useRef(signal?.count ?? 0);
  useEffect(() => {
    if (!signal || signal.count === seen.current) return;
    seen.current = signal.count;
    if (reloadCovers(signal.target, pathname)) void retry();
  }, [signal, pathname, retry]);
}

/** Root error boundary: last resort for errors outside any screen. */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={[styles.fill, { backgroundColor: "#F4F6F9" }]}>
      <ScrollView contentContainerStyle={styles.center}>
        <Text style={[styles.title, { color: "#171A1F" }]}>RE-Money stopped unexpectedly</Text>
        <Text style={[styles.body, { color: "#5C6470" }]}>
          Your data is safe on this phone. Tap Restart to reopen the app.
        </Text>
        {__DEV__ ? <Text style={[styles.detail, { color: "#C62828" }]}>{error.message}</Text> : null}
        <Button label="Restart" onPress={() => void retry()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  title: { fontSize: font.title + 2, fontWeight: "800", textAlign: "center" },
  body: { fontSize: font.body, textAlign: "center" },
  detail: { fontSize: font.small, textAlign: "center" },
  actions: { gap: spacing.sm, alignSelf: "stretch" },
});
