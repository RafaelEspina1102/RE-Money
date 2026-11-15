import { router, useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";

/**
 * Asks before a form with unsaved changes is closed by ✕, Cancel, the backdrop,
 * or Android back (architecture §6.10). Call `leave()` after a successful save
 * to close without asking.
 */
export function useDiscardGuard(dirty: boolean) {
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState(false);

  usePreventRemove(dirty && !leaving, ({ data }) => {
    Alert.alert("Discard changes?", "What you entered will be lost.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // Runs after the commit that turned the guard off, so the back action isn't blocked.
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving]);

  return { leave: () => setLeaving(true) };
}

/** True when any value differs from its starting snapshot. */
export function isDirty(current: unknown, initial: unknown): boolean {
  return JSON.stringify(current) !== JSON.stringify(initial);
}
