import { router } from "expo-router";
import { useState } from "react";

import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, SegmentedControl, TextField } from "@/shared/components/controls";
import { DateField } from "@/shared/components/DateTimeField";
import { FloatingCard } from "@/shared/components/FloatingCard";
import type { CategoryChoice } from "@/shared/components/EntryForm";
import type { AccountChoice } from "@/shared/components/MovementForm";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { NegativeBalanceWarning } from "@/shared/components/NegativeBalanceWarning";
import { SelectField, type SelectOption } from "@/shared/components/Pickers";
import {
  InstallmentFields,
  type InstallmentState,
  useInitialInstallments,
  useInstallmentPlan,
} from "@/shared/components/InstallmentFields";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";
import { addMonthsToLocalDate, todayLocalDate } from "@/shared/lib/dates";

import { useCreateCreditPurchase, useUpdateCredit } from "../hooks/useCredits";
import type { CreditForm } from "../services/creditService";

type Mode = "expense" | "transfer";

/**
 * Debt → Credit → Add credit (owner rule 2026-11-19): spend from a credit
 * account (Expense: category) or move money out of it (Transfer: to account).
 * Either way the expense/transfer is recorded now and the credit is created,
 * due a month from today unless changed or cleared.
 */
function NewCreditCard({
  creditAccounts,
  cashAccounts,
  categories,
}: {
  creditAccounts: AccountChoice[];
  cashAccounts: AccountChoice[];
  categories: CategoryChoice[];
}) {
  const parse = useAmountParser();
  const formatMoney = useFormatMoney();
  const create = useCreateCreditPurchase();
  const [mode, setMode] = useState<Mode>("expense");
  const [creditAccountId, setCreditAccountId] = useState<number | null>(creditAccounts[0]?.id ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(cashAccounts[0]?.id ?? null);
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState<string | null>(() => addMonthsToLocalDate(todayLocalDate(), 1));
  const [note, setNote] = useState("");
  const initialInstallments = useInitialInstallments();
  const toPlan = useInstallmentPlan();
  const [installments, setInstallments] = useState<InstallmentState>(() => initialInstallments(null));

  const form = { mode, creditAccountId, categoryId, toAccountId, amount, dueDate, note, installments };
  const [snapshot] = useState(() => form);
  const { leave } = useDiscardGuard(isDirty(form, snapshot));

  const toOption = (account: AccountChoice, credit: boolean): SelectOption<number> => ({
    value: account.id,
    label: account.name,
    description: credit ? `${formatMoney(account.balanceMinor)} available` : formatMoney(account.balanceMinor),
    icon: account.icon,
    color: account.color,
  });
  const source = creditAccounts.find((account) => account.id === creditAccountId);
  const target = cashAccounts.find((account) => account.id === toAccountId);
  const amountMinor = parse(amount);

  const save = async () => {
    const result = await create.mutate({
      mode,
      creditAccountId,
      categoryId,
      toAccountId,
      amountMinor,
      dueDate,
      note,
      plan: toPlan(installments),
    });
    if (result.ok) leave();
  };

  if (creditAccounts.length === 0) {
    return (
      <FloatingCard
        title="New credit"
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
            <Button
              label="Add credit account"
              onPress={() => router.replace({ pathname: "/account", params: { kind: "credit" } })}
            />
          </>
        }
      >
        <Muted>
          Credits come from a credit account (like a credit card). Add one in Accounts → Credit accounts with its credit
          limit, then spend or transfer from it here or with the + button.
        </Muted>
      </FloatingCard>
    );
  }

  return (
    <FloatingCard
      title="New credit"
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={create.pending} />
        </>
      }
    >
      <SegmentedControl<Mode>
        options={[
          { value: "expense", label: "Expense" },
          { value: "transfer", label: "Transfer" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <SelectField
        label="Credit account"
        value={creditAccountId}
        options={creditAccounts.map((account) => toOption(account, true))}
        onChange={setCreditAccountId}
      />
      {mode === "expense" ? (
        <SelectField
          label="Category"
          value={categoryId}
          options={categories.map((category) => ({
            value: category.id,
            label: category.name,
            icon: category.icon,
            color: category.color,
            indent: category.depth === 1,
          }))}
          onChange={setCategoryId}
          emptyMessage="No expense categories yet."
        />
      ) : (
        <SelectField
          label="To account"
          value={toAccountId}
          options={cashAccounts.map((account) => toOption(account, false))}
          onChange={setToAccountId}
          emptyMessage="Add a regular account to transfer to."
        />
      )}
      <AmountInput label="Amount" value={amount} onChange={setAmount} />
      {source && amountMinor && amountMinor > 0 ? (
        <NegativeBalanceWarning accountName={source.name} resultMinor={source.balanceMinor - amountMinor} credit />
      ) : null}
      {installments.enabled ? null : (
        <DateField label="Deadline (optional)" value={dueDate} onChange={setDueDate} optional />
      )}
      <InstallmentFields
        state={installments}
        onChange={(next) => {
          if (next.enabled && !dueDate) setDueDate(addMonthsToLocalDate(todayLocalDate(), 1));
          setInstallments(next);
        }}
        amountMinor={amountMinor}
        firstDue={dueDate}
        onFirstDueChange={setDueDate}
      />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
      <Muted>
        {mode === "expense"
          ? "Saved as an expense from the credit account (it shows in Records). The credit is named after the category."
          : `Saved as a transfer from the credit account. The credit is named "Transfer to ${target?.name ?? "<account>"}".`}
      </Muted>
      <ErrorText message={create.error} />
    </FloatingCard>
  );
}

/** Edit a credit. One from a credit account keeps its name; changing the amount changes its expense/transfer too. */
function EditCreditCard({ initial }: { initial: CreditForm }) {
  const toInput = useMinorToInput();
  const parse = useAmountParser();
  const update = useUpdateCredit();
  const sourced = initial.source !== null;
  const [name, setName] = useState(initial.name);
  const [amount, setAmount] = useState(toInput(initial.owedMinor));
  const [dueDate, setDueDate] = useState<string | null>(initial.dueDate);
  const [note, setNote] = useState(initial.note);
  const initialInstallments = useInitialInstallments();
  const toPlan = useInstallmentPlan();
  const [installments, setInstallments] = useState<InstallmentState>(() => initialInstallments(initial));

  const form = { name, amount, dueDate, note, installments };
  const [snapshot] = useState(() => form);
  const { leave } = useDiscardGuard(isDirty(form, snapshot));
  const save = async () => {
    const result = await update.mutate(initial.id, {
      name,
      icon: initial.icon,
      owedMinor: parse(amount),
      dueDate,
      note,
      plan: toPlan(installments),
    });
    if (result.ok) leave();
  };

  return (
    <FloatingCard
      title="Edit credit"
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={update.pending} />
        </>
      }
    >
      {sourced ? (
        <Muted>
          {initial.source === "transfer" ? "Transfer" : "Expense"} from {initial.accountName ?? "a credit account"}:{" "}
          {initial.name}. Changing the amount also changes that {initial.source} in Records.
        </Muted>
      ) : (
        <TextField label="Name of the credit card" value={name} onChangeText={setName} maxLength={60} />
      )}
      <AmountInput label="Amount to be paid" value={amount} onChange={setAmount} />
      {sourced ? null : <Muted>Recording a credit doesn&apos;t move money. Payments do, and they show in Records.</Muted>}
      {installments.enabled ? null : (
        <DateField label="Deadline (optional)" value={dueDate} onChange={setDueDate} optional />
      )}
      <InstallmentFields
        state={installments}
        onChange={(next) => {
          if (next.enabled && !dueDate) setDueDate(addMonthsToLocalDate(todayLocalDate(), 1));
          setInstallments(next);
        }}
        amountMinor={parse(amount)}
        firstDue={dueDate}
        onFirstDueChange={setDueDate}
      />
      {installments.enabled && initial.paidMinor > 0 ? (
        <Muted>Payments already made count toward the first installments.</Muted>
      ) : null}
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
      <ErrorText message={update.error} />
    </FloatingCard>
  );
}

export function CreditFormCard({
  initial,
  creditAccounts,
  cashAccounts,
  categories,
}: {
  initial: CreditForm | null;
  creditAccounts: AccountChoice[];
  cashAccounts: AccountChoice[];
  categories: CategoryChoice[];
}) {
  return initial ? (
    <EditCreditCard initial={initial} />
  ) : (
    <NewCreditCard creditAccounts={creditAccounts} cashAccounts={cashAccounts} categories={categories} />
  );
}
