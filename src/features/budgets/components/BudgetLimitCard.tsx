import { router } from "expo-router";
import { useState } from "react";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { formatPeriod } from "@/shared/lib/dates";

import { useRemoveBudget, useSetBudget } from "../hooks/useBudgets";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

export function BudgetLimitCard({
  categoryId,
  categoryName,
  currentLimit,
}: {
  categoryId: number;
  categoryName: string;
  currentLimit: number | null;
}) {
  const { period } = usePeriod();
  const { currency } = useSettings();
  const toInput = useMinorToInput();
  const parse = useAmountParser();
  const set = useSetBudget();
  const remove = useRemoveBudget();
  const [amount, setAmount] = useState(currentLimit !== null ? toInput(currentLimit) : "");

  const [initialSnapshot] = useState(() => ({ amount }));
  const { leave } = useDiscardGuard(isDirty({ amount }, initialSnapshot));
  const save = async () => {
    const result = await set.mutate(categoryId, period, parse(amount));
    if (result.ok) leave();
  };
  const clear = async () => {
    const result = await remove.mutate(categoryId, period);
    if (result.ok) leave();
  };

  return (
    <FloatingCard
      title={`Budget · ${categoryName}`}
      footer={
        <>
          {currentLimit !== null ? <Button label="Remove" variant="danger" onPress={clear} loading={remove.pending} /> : null}
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={set.pending} />
        </>
      }
    >
      <Muted>
        Monthly limit for {formatPeriod(period, currency.locale)}. Spending in its subcategories counts too.
      </Muted>
      <AmountInput label="Limit" value={amount} onChange={setAmount} autoFocus />
      <ErrorText message={set.error ?? remove.error} />
    </FloatingCard>
  );
}
