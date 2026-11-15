import { router } from "expo-router";
import { useState } from "react";

import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, TextField } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { FloatingCard } from "@/shared/components/FloatingCard";
import type { AccountChoice } from "@/shared/components/MovementForm";
import { IconPicker, SelectField } from "@/shared/components/Pickers";

import { useCreateSavingsGoal, useUpdateSavingsGoal } from "../hooks/useSavings";
import type { GoalForm } from "../services/savingsService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

const GOAL_ICONS = ["piggy-bank", "plane", "house", "car", "graduation-cap", "gift", "smartphone", "heart-pulse", "baby", "sparkles"];

/** Goal amount, name, initial amount (+ account), optional target date, note. */
export function SavingsGoalFormCard({ initial, accounts }: { initial: GoalForm | null; accounts: AccountChoice[] }) {
  const toInput = useMinorToInput();
  const parse = useAmountParser();
  const create = useCreateSavingsGoal();
  const update = useUpdateSavingsGoal();
  const [target, setTarget] = useState(initial ? toInput(initial.targetMinor) : "");
  const [name, setName] = useState(initial?.name ?? "");
  const [initialAmount, setInitialAmount] = useState("");
  const [accountId, setAccountId] = useState<number | null>(initial?.accountId ?? null);
  const [dueDate, setDueDate] = useState<string | null>(initial?.dueDate ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "piggy-bank");
  const initialMinor = initialAmount.trim() === "" ? 0 : parse(initialAmount);

  const [initialSnapshot] = useState(() => ({ target, name, initialAmount, accountId, dueDate, note, icon }));
  const { leave } = useDiscardGuard(isDirty({ target, name, initialAmount, accountId, dueDate, note, icon }, initialSnapshot));
  const save = async () => {
    const result = initial
      ? await update.mutate(initial.id, { name, icon, targetMinor: parse(target), accountId, dueDate, note })
      : await create.mutate({
          name,
          icon,
          targetMinor: parse(target),
          initialMinor,
          accountId,
          dueDate,
          note,
          occurredAt: Date.now(),
        });
    if (result.ok) leave();
  };

  return (
    <FloatingCard
      title={initial ? "Edit goal" : "New savings goal"}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={create.pending || update.pending} />
        </>
      }
    >
      <AmountInput label="Goal amount" value={target} onChange={setTarget} autoFocus={!initial} />
      <TextField label="Name of the goal" value={name} onChangeText={setName} maxLength={60} placeholder="e.g. Emergency fund" />
      {initial ? null : <AmountInput label="Initial amount" value={initialAmount} onChange={setInitialAmount} />}
      <SelectField
        label={initial || !initialMinor ? "Default account (optional)" : "Take initial amount from"}
        value={accountId}
        options={accounts.map((account) => ({ value: account.id, label: account.name, icon: account.icon, color: account.color }))}
        onChange={setAccountId}
        placeholder="No account"
        allowClear="No account"
        emptyMessage="Add an account first."
      />
      {!initial && initialMinor ? (
        <Muted>The initial amount is a real deposit: it leaves this account and shows in Records.</Muted>
      ) : (
        <Muted>Pre-selected when you deposit or withdraw. You can still pick another account each time.</Muted>
      )}
      <DateField label="Target date (optional)" value={dueDate} onChange={setDueDate} optional />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
      <IconPicker icons={GOAL_ICONS} value={icon} color="#1E6FD9" onChange={setIcon} />
      <ErrorText message={create.error ?? update.error} />
    </FloatingCard>
  );
}
