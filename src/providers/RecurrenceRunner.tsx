import { useEffect } from "react";
import { AppState } from "react-native";

import { runRecurrences } from "@/features/recurrences/services/recurrenceService";
import { onReload } from "@/shared/lib/reload";

/**
 * Adds due recurring transactions when the app starts and whenever it returns
 * to the foreground, first downloading any exchange rates they need (at most
 * once a day for today's rates; only if the internet switch is on). There are no background jobs (reminder
 * notifications are scheduled alarms, not code), so missed occurrences are caught up on the next open, as in
 * MoneyWallet. Renders nothing.
 */
export function RecurrenceRunner() {
  useEffect(() => {
    const run = () => {
      runRecurrences().catch((error: unknown) => {
        if (__DEV__) console.warn("Recurrence generation failed", error);
      });
    };
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    // Settings → Reload: errors are reported back to the Reload card.
    const offReload = onReload((target) =>
      target === "recurrences" || target === "everything" ? runRecurrences() : undefined,
    );
    return () => {
      subscription.remove();
      offReload();
    };
  }, []);
  return null;
}
