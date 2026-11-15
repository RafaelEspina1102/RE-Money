import { createContext, type ReactNode, use, useMemo, useState } from "react";

import { addMonths, currentPeriod } from "@/shared/lib/dates";

interface PeriodContextValue {
  period: string;
  setPeriod: (period: string) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
}

const PeriodContext = createContext<PeriodContextValue | null>(null);

/** The selected `YYYY-MM`, shared by Records, Analysis and Budget (architecture §6.8). */
export function PeriodProvider({ children }: { children: ReactNode }) {
  const [period, setPeriod] = useState(() => currentPeriod());
  const value = useMemo(
    () => ({
      period,
      setPeriod,
      goToPreviousMonth: () => setPeriod((current) => addMonths(current, -1)),
      goToNextMonth: () => setPeriod((current) => addMonths(current, 1)),
    }),
    [period],
  );
  return <PeriodContext value={value}>{children}</PeriodContext>;
}

export function usePeriod(): PeriodContextValue {
  const value = use(PeriodContext);
  if (!value) throw new Error("usePeriod must be used inside PeriodProvider");
  return value;
}
