import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import { onDatabaseChange } from "@/db/changes";
import { renderBalanceWidget } from "@/features/widgets/renderWidget";
import { BALANCE_WIDGET } from "@/features/widgets/services/widgetService";
import { onReload } from "@/shared/lib/reload";

/** Waits for a burst of edits to settle before redrawing. */
const DEBOUNCE_MS = 1000;

function update(): Promise<void> {
  return requestWidgetUpdate({ widgetName: BALANCE_WIDGET, renderWidget: renderBalanceWidget }).catch((error: unknown) => {
    if (__DEV__) console.warn("Widget update failed", error);
  });
}

/**
 * Keeps home-screen widgets in line with the data while the app runs: on start, after any
 * database change (records, accounts, settings such as currency or theme), when the app returns
 * to the front (a new day can change "as of today" balances) and on Settings → Reload.
 * Android also refreshes them hourly through `widgetTaskHandler`. Renders nothing.
 */
export function WidgetUpdater() {
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void update();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onDatabaseChange(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void update(), DEBOUNCE_MS);
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void update();
    });
    const offReload = onReload((target) => (target === "widget" || target === "everything" ? update() : undefined));
    return () => {
      unsubscribe();
      offReload();
      subscription.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return null;
}
