import { useState } from "react";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted, TextField } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

import { useSaveManualRate, useUpdateRatesNow } from "../hooks/useExchangeRates";

/** Enter today's rate by hand (e.g. offline). Releases occurrences waiting for a rate. */
export function ManualRateCard({ currency: foreign }: { currency: string }) {
  const { currency } = useSettings();
  const save = useSaveManualRate();
  const sync = useUpdateRatesNow();
  const [rate, setRate] = useState("");
  const { leave } = useDiscardGuard(isDirty(rate, ""));
  const submit = async () => {
    const result = await save.mutate(foreign, rate);
    if (!result.ok) return;
    void sync.mutate();
    leave();
  };
  return (
    <FloatingCard title={`${foreign} rate`} footer={<Button label="Save rate" onPress={() => void submit()} loading={save.pending} disabled={!rate.trim()} />}>
      <Muted>How many {currency.code} is 1 {foreign} worth today? It&apos;s used until a downloaded rate replaces it.</Muted>
      <TextField
        label={`1 ${foreign} = ? ${currency.code}`}
        value={rate}
        onChangeText={(text) => setRate(text.replace(/[^0-9.]/g, ""))}
        keyboardType="decimal-pad"
        placeholder="e.g. 63.72"
        autoFocus
      />
      <ErrorText message={save.error} />
    </FloatingCard>
  );
}
