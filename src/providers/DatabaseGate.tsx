import { type ReactNode, useEffect, useState } from "react";

import { initializeDatabase } from "@/db/client";

/**
 * Renders `children` once the database is ready, for screens that open outside the app's
 * router (the home-screen widget's setup screen). Unlike `DatabaseProvider` it leaves the
 * splash screen alone; the app's own recovery screen handles a failed migration.
 */
export function DatabaseGate({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let active = true;
    initializeDatabase().then(
      () => {
        if (active) setState("ready");
      },
      (error: unknown) => {
        if (__DEV__) console.error("Database initialization failed", error);
        if (active) setState("error");
      },
    );
    return () => {
      active = false;
    };
  }, []);
  if (state === "ready") return children;
  return state === "loading" ? loading : failed;
}
