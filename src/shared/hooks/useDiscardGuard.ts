import { router, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";

/**
 * Asks before a form with unsaved changes is closed by ✕, Cancel, the backdrop,
 * or Android back (architecture §6.10). Call `leave()` after a successful save
 * to close without asking.
 *
 * Expo Router's vendored `usePreventRemove` differs from upstream React
 * Navigation: re-dispatching `data.action` is blocked again by the still-active
 * guard. "Discard" must call `repeat()`, which disables the guard and then
 * performs the original navigation.
 */
export function useDiscardGuard(dirty: boolean) {
  const [leaving, setLeaving] = useState(false);

  const disablePrevention = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert("Discard changes?", "What you entered will be lost.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: repeat },
    ]);
  });

  // Runs after the commit that turned the guard off, so the back action isn't blocked.
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving]);

  return {
    leave: () => {
      disablePrevention();
      setLeaving(true);
    },
  };
}

/** True when any value differs from its starting snapshot. */
export function isDirty(current: unknown, initial: unknown): boolean {
  return JSON.stringify(current) !== JSON.stringify(initial);
}
