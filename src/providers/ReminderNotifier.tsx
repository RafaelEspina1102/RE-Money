import { useEffect } from "react";
import { AppState } from "react-native";

import { onDatabaseChange } from "@/db/changes";
import { syncPhoneReminders } from "@/features/notifications/services/phoneNotifications";
import { useTutorialPending } from "@/features/tutorial/hooks/useTutorial";
import { onReload } from "@/shared/lib/reload";

/** Waits for a burst of edits to settle before rescheduling. */
const DEBOUNCE_MS = 1500;

function sync(askPermission = false) {
  syncPhoneReminders({ askPermission }).catch((error: unknown) => {
    if (__DEV__) console.warn("Reminder notification sync failed", error);
  });
}

/**
 * Keeps the phone's scheduled reminder notifications in line with the data:
 * on start (asking for notification permission once, if phone reminders are
 * on, but not while the first-run tutorial still has to be shown), when the app returns to the foreground, and after any database change.
 * Renders nothing.
 */
export function ReminderNotifier() {
  const tutorialPending = useTutorialPending();
  useEffect(() => {
    sync(!tutorialPending);
  }, [tutorialPending]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onDatabaseChange(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => sync(), DEBOUNCE_MS);
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    const offReload = onReload((target) =>
      target === "notifications" || target === "everything" ? syncPhoneReminders({ askPermission: false }) : undefined,
    );
    return () => {
      unsubscribe();
      offReload();
      subscription.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return null;
}
