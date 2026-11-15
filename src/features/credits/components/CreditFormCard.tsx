import { router } from "expo-router";
import { useState } from "react";

import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, TextField } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { FloatingCard } from "@/shared/components/FloatingCard";

import { useCreateCredit, useUpdateCredit } from "../hooks/useCredits";
import type { CreditForm } from "../services/creditService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

/** Add/edit credit: name of the card, amount to be paid, expiration, note. */
export function CreditFormCard({ initial }: { initial: CreditForm | null }) {
  const toInput = useMinorToInput();
  const parse = useAmountParser();
  const create = useCreateCredit();
  const update = useUpdateCredit();
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial ? toInput(initial.owedMinor) : "");
  const [dueDate, setDueDate] = useState<string | null>(initial?.dueDate ?? null);
  const [note, setNote] = useState(initial?.note ?? "");

  const [initialSnapshot] = useState(() => ({ name, amount, dueDate, note }));
  const { leave } = useDiscardGuard(isDirty({ name, amount, dueDate, note }, initialSnapshot));
  const save = async () => {
    const input = { name, icon: "credit-card", owedMinor: parse(amount), dueDate, note };
    const result = initial ? await update.mutate(initial.id, input) : await create.mutate(input);
    if (result.ok) leave();
  };

  return (
    <FloatingCard
      title={initial ? "Edit credit" : "New credit"}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={create.pending || update.pending} />
        </>
      }
    >
      <TextField label="Name of the credit card" value={name} onChangeText={setName} maxLength={60} />
      <AmountInput label="Amount to be paid" value={amount} onChange={setAmount} />
      <Muted>Recording a credit doesn&apos;t move money. Payments do, and they show in Records.</Muted>
      <DateField label="Expiration (optional)" value={dueDate} onChange={setDueDate} optional />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
      <ErrorText message={create.error ?? update.error} />
    </FloatingCard>
  );
}
