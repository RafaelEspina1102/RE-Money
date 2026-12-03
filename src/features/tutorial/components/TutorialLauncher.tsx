import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

import { useTutorialPending } from "../hooks/useTutorial";

/**
 * Opens the first-run tutorial over Records. Waits until Records is focused, so after
 * Reset everything it opens once the reset screen has closed. Renders nothing.
 */
export function TutorialLauncher() {
  const pending = useTutorialPending();
  // Closing the tutorial focuses Records just before "complete" is saved; don't open it again then.
  const opened = useRef(false);
  useEffect(() => {
    if (!pending) opened.current = false;
  }, [pending]);
  useFocusEffect(
    useCallback(() => {
      if (!pending || opened.current) return;
      opened.current = true;
      router.push("/tutorial");
    }, [pending]),
  );
  return null;
}
