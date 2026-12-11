import { router } from "expo-router";
import { useState } from "react";

import type { DebtDirection } from "@/db/schema";
import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, SegmentedControl, TextField } from "@/shared/components/controls";
import { DateField, DateTimeField } from "@/shared/components/DateTimeField";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { useFormatMoney } from "@/shared/components/MoneyText";
import type { AccountChoice } from "@/shared/components/MovementForm";
import { SelectField } from "@/shared/components/Pickers";
import {
  InstallmentFields,
  type InstallmentState,
  useInitialInstallments,
  useInstallmentPlan,
} from "@/shared/components/InstallmentFields";

import { useCreateDebt, useUpdateDebt } from "../hooks/useDebts";
import type { DebtForm } from "../services/debtService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";
import { addMonthsToLocalDate, toLocalDate } from "@/shared/lib/dates";

/**
 * Add/edit debt (product spec §7): Borrowing | Lending, name, amount, date,
 * deadline, optional account (moves money and shows in Records), notes.
 */
export function DebtFormCard({ initial, accounts }: { initial: DebtForm | null; accounts: AccountChoice[] }) {
  const toInput = useMinorToInput();
  const formatMoney = useFormatMoney();
  const parse = useAmountParser();
  const create = useCreateDebt();
  const update = useUpdateDebt();
  const [direction, setDirection] = useState<DebtDirection>(initial?.direction ?? "borrowed");
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial ? toInput(initial.principalMinor) : "");
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const [dueDate, setDueDate] = useState<string | null>(initial?.dueDate ?? null);
  const [accountId, setAccountId] = useState<number | null>(initial?.accountId ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const initialInstallments = useInitialInstallments();
  const toPlan = useInstallmentPlan();
  const [installments, setInstallments] = useState<InstallmentState>(() => initialInstallments(initial));

  const form = { direction, name, amount, occurredAt, dueDate, accountId, note, installments };
  const [initialSnapshot] = useState(() => form);
  const { leave } = useDiscardGuard(isDirty(form, initialSnapshot));
  const save = async () => {
    const input = {
      direction,
      name,
      icon: "handshake",
      principalMinor: parse(amount),
      occurredAt,
      dueDate,
      accountId,
      note,
      plan: toPlan(installments),
    };
    const result = initial ? await update.mutate(initial.id, input) : await create.mutate(input);
    if (result.ok) leave();
  };

  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: account.name,
    icon: account.icon,
    color: account.color,
  }));

  return (
    <FloatingCard
      title={initial ? "Edit debt" : "New debt"}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={create.pending || update.pending} />
        </>
      }
    >
      <SegmentedControl
        options={[
          { value: "borrowed", label: "Borrowing" },
          { value: "lent", label: "Lending" },
        ]}
        value={direction}
        onChange={setDirection}
        disabled={initial !== null}
      />
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder={direction === "borrowed" ? "Who lent you the money?" : "Who did you lend to?"}
        maxLength={60}
      />
      <AmountInput label="Amount" value={amount} onChange={setAmount} />
      {initial && initial.paidMinor > 0 ? (
        <Muted>
          {direction === "borrowed" ? "Already paid" : "Already received"}: {formatMoney(initial.paidMinor)}. If you set
          the amount lower than that, the extra counts as {direction === "borrowed" ? "an expense" : "income"}.
        </Muted>
      ) : null}
      <DateTimeField label="Date" value={occurredAt} onChange={setOccurredAt} />
      {installments.enabled ? null : (
        <DateField label="Deadline (optional)" value={dueDate} onChange={setDueDate} optional />
      )}
      <InstallmentFields
        state={installments}
        onChange={(next) => {
          // The first installment needs a date: default to a month after the debt date.
          if (next.enabled && !installments.enabled && !dueDate) {
            setDueDate(addMonthsToLocalDate(toLocalDate(new Date(occurredAt)), 1));
          }
          setInstallments(next);
        }}
        amountMinor={parse(amount)}
        firstDue={dueDate}
        onFirstDueChange={setDueDate}
        receiving={direction === "lent"}
      />
      {initial ? (
        <Muted>
          {initial.accountId
            ? "The account is fixed after creation. Delete and recreate the debt to change it."
            : "This debt was recorded without an account."}
        </Muted>
      ) : (
        <>
          <SelectField
            label="Account (optional)"
            value={accountId}
            options={accountOptions}
            onChange={setAccountId}
            placeholder="No account"
            allowClear="No account"
            emptyMessage="Add an account to link this debt to it."
          />
          <Muted>
            {accountId
              ? direction === "borrowed"
                ? "The amount will be added to this account and shown in Records."
                : "The amount will be taken from this account and shown in Records."
              : "Without an account, no money moves; only the debt is tracked."}
          </Muted>
        </>
      )}
      <TextField label="Notes (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
      <ErrorText message={create.error ?? update.error} />
    </FloatingCard>
  );
}
