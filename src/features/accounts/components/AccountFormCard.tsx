import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

import { ACCOUNT_ICON_KEYS } from "@/shared/components/AppIcon";
import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, SegmentedControl, SwitchRow, TextField } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { ColorPicker, IconPicker, SelectField } from "@/shared/components/Pickers";
import { useCurrency } from "@/providers/SettingsProvider";
import { formatLocalDate } from "@/shared/lib/dates";

import { useAccountOptions, useCreateAccount, useDeleteOrArchiveAccount, useUpdateAccount } from "../hooks/useAccounts";
import type { AccountForm } from "../services/accountService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

/**
 * Add/edit account card: name (default "Untitled"), initial amount (default 0), icon.
 * A credit account (chosen when adding; fixed afterwards) asks for its credit limit instead,
 * and can be a secured card: a security deposit paid from a regular account (kept in Debts).
 */
export function AccountFormCard({
  initial,
  initialKind = "cash",
}: {
  initial: AccountForm | null;
  initialKind?: "cash" | "credit";
}) {
  const currency = useCurrency();
  const toInput = useMinorToInput();
  const parse = useAmountParser(true);
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const remove = useDeleteOrArchiveAccount();
  const [kind, setKind] = useState<"cash" | "credit">(initial?.kind ?? initialKind);
  const credit = kind === "credit";
  const [name, setName] = useState(initial?.name ?? "Untitled");
  const [amount, setAmount] = useState(initial ? toInput(initial.openingBalanceMinor) : credit ? "" : "0");
  const [icon, setIcon] = useState(initial?.icon ?? (credit ? "credit-card" : "wallet"));
  const [color, setColor] = useState(initial?.color ?? "#1E88E5");
  const [amountError, setAmountError] = useState<string | null>(null);
  const formatMoney = useFormatMoney();
  const cashAccounts = useAccountOptions("cash").data ?? [];
  const deposit = initial?.deposit ?? null;
  const [secured, setSecured] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [fromAccountId, setFromAccountId] = useState<number | null>(null);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [fromError, setFromError] = useState<string | null>(null);
  const addingDeposit = credit && secured && !deposit;

  const form = { kind, name, amount, icon, color, secured, depositAmount, fromAccountId };
  const [initialSnapshot] = useState(() => form);
  const { leave } = useDiscardGuard(isDirty(form, initialSnapshot));
  const save = async () => {
    const openingBalanceMinor = amount.trim() === "" ? 0 : parse(amount);
    if (openingBalanceMinor === null || (credit && openingBalanceMinor <= 0)) {
      setAmountError(credit ? "Enter a credit limit greater than zero." : "Enter a valid amount.");
      return;
    }
    setAmountError(null);
    let securityDeposit = null;
    if (addingDeposit) {
      const depositMinor = parse(depositAmount);
      const amountOk = depositMinor !== null && depositMinor > 0;
      setDepositError(amountOk ? null : "Enter a deposit greater than zero.");
      setFromError(fromAccountId === null ? "Choose the account the deposit was paid from." : null);
      if (!amountOk || fromAccountId === null) return;
      securityDeposit = { amountMinor: depositMinor, fromAccountId };
    }
    const input = { name, icon, color, openingBalanceMinor, securityDeposit };
    const result = initial ? await update.mutate(initial.id, input) : await create.mutate({ ...input, kind });
    if (result.ok) leave();
  };

  const confirmDelete = () => {
    if (!initial) return;
    Alert.alert(
      initial.hasEntries ? "Archive this account?" : "Delete this account?",
      initial.hasEntries
        ? "It has transactions, so it will be archived instead. It leaves Total balance, and records that only use it are hidden. Debts, credits and savings keep their payments. Restore it any time from Recently deleted → Archived."
        : initial.deposit
          ? "This account has no transactions and will be removed, together with its security deposit (the money goes back to the account it was paid from)."
          : "This account has no transactions and will be removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: initial.hasEntries ? "Archive" : "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await remove.mutate(initial.id);
            if (result.ok) leave();
          },
        },
      ],
    );
  };

  const pending = create.pending || update.pending;
  return (
    <FloatingCard
      title={initial ? (credit ? "Edit credit account" : "Edit account") : credit ? "New credit account" : "New account"}
      footer={
        <>
          {initial && !initial.archived ? (
            <Button label={initial.hasEntries ? "Archive" : "Delete"} variant="danger" onPress={confirmDelete} />
          ) : null}
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={pending} />
        </>
      }
    >
      {initial ? null : (
        <SegmentedControl<"cash" | "credit">
          options={[
            { value: "cash", label: "Regular" },
            { value: "credit", label: "Credit account" },
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next);
            if (next === "credit" && amount === "0") setAmount("");
            if (next === "cash" && amount === "") setAmount("0");
            if (icon === "wallet" || icon === "credit-card") setIcon(next === "credit" ? "credit-card" : "wallet");
          }}
        />
      )}
      <TextField label="Name" value={name} onChangeText={setName} selectTextOnFocus maxLength={60} />
      {credit ? (
        <>
          <AmountInput label="Credit limit" value={amount} onChange={setAmount} error={amountError} />
          <Muted>
            The balance shows how much credit is left. Spending or transferring from it adds a credit in Debt → Credit
            (due in a month); paying that credit gives the amount back. Not counted in Total balance.
          </Muted>
          {deposit ? (
            <>
              <Muted>
                Security deposit {formatMoney(deposit.principalMinor)}
                {deposit.fromAccountName ? ` paid from ${deposit.fromAccountName}` : ""}.{" "}
                {deposit.outstandingMinor > 0
                  ? `The bank still holds ${formatMoney(deposit.outstandingMinor)}.`
                  : "The bank has given it back."}{" "}
                Change it or record the refund in Debts.
              </Muted>
              <Button
                label="Open security deposit"
                variant="secondary"
                onPress={() =>
                  router.push({ pathname: "/debt-detail", params: { kind: "debt", id: String(deposit.debtId) } })
                }
              />
            </>
          ) : (
            <SwitchRow
              label="Secured card"
              description="You paid the bank a security deposit for this card."
              value={secured}
              onChange={setSecured}
            />
          )}
          {addingDeposit ? (
            <>
              <AmountInput
                label="Security deposit"
                value={depositAmount}
                onChange={setDepositAmount}
                error={depositError}
              />
              <SelectField
                label="Paid from"
                value={fromAccountId}
                options={cashAccounts.map((account) => ({
                  value: account.id,
                  label: account.name,
                  icon: account.icon,
                  color: account.color,
                }))}
                onChange={setFromAccountId}
                placeholder="Choose an account"
                emptyMessage="Add a regular account first."
                error={fromError}
              />
              <Muted>
                The deposit is taken from this account now. It is kept in Debts as money the bank owes you
                (&quot;{`Security deposit · ${name.trim() || "Untitled"}`}&quot;), not as an expense; record the
                refund there when you get it back. The credit limit above is what the bank gave you.
              </Muted>
            </>
          ) : null}
        </>
      ) : (
        <AmountInput label="Initial amount" value={amount} onChange={setAmount} error={amountError} allowNegative />
      )}
      {initial?.hasEntries && !credit ? (
        <Muted>
          Changing the initial amount updates this account&apos;s balance in every month from{" "}
          {formatLocalDate(initial.openedOn, currency.locale)} onward.
        </Muted>
      ) : null}
      <IconPicker icons={ACCOUNT_ICON_KEYS} value={icon} color={color} onChange={setIcon} />
      <ColorPicker value={color} onChange={setColor} />
      <ErrorText message={create.error ?? update.error ?? remove.error} />
    </FloatingCard>
  );
}
