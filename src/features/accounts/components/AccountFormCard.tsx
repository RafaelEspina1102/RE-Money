import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

import { ACCOUNT_ICON_KEYS } from "@/shared/components/AppIcon";
import { AmountInput, useAmountParser, useMinorToInput } from "@/shared/components/AmountInput";
import { Button, ErrorText, Muted, TextField } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { ColorPicker, IconPicker } from "@/shared/components/Pickers";
import { useCurrency } from "@/providers/SettingsProvider";
import { formatLocalDate } from "@/shared/lib/dates";

import { useCreateAccount, useDeleteOrArchiveAccount, useUpdateAccount } from "../hooks/useAccounts";
import type { AccountForm } from "../services/accountService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

/** Add/edit account card: name (default "Untitled"), initial amount (default 0), icon. */
export function AccountFormCard({ initial }: { initial: AccountForm | null }) {
  const currency = useCurrency();
  const toInput = useMinorToInput();
  const parse = useAmountParser(true);
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const remove = useDeleteOrArchiveAccount();
  const [name, setName] = useState(initial?.name ?? "Untitled");
  const [amount, setAmount] = useState(initial ? toInput(initial.openingBalanceMinor) : "0");
  const [icon, setIcon] = useState(initial?.icon ?? "wallet");
  const [color, setColor] = useState(initial?.color ?? "#1E88E5");
  const [amountError, setAmountError] = useState<string | null>(null);

  const [initialSnapshot] = useState(() => ({ name, amount, icon, color }));
  const { leave } = useDiscardGuard(isDirty({ name, amount, icon, color }, initialSnapshot));
  const save = async () => {
    const openingBalanceMinor = amount.trim() === "" ? 0 : parse(amount);
    if (openingBalanceMinor === null) {
      setAmountError("Enter a valid amount.");
      return;
    }
    setAmountError(null);
    const input = { name, icon, color, openingBalanceMinor };
    const result = initial ? await update.mutate(initial.id, input) : await create.mutate(input);
    if (result.ok) leave();
  };

  const confirmDelete = () => {
    if (!initial) return;
    Alert.alert(
      initial.hasEntries ? "Archive this account?" : "Delete this account?",
      initial.hasEntries
        ? "It has transactions, so it will be archived: hidden from new transactions but kept in history and totals."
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
      title={initial ? "Edit account" : "New account"}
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
      <TextField label="Name" value={name} onChangeText={setName} selectTextOnFocus maxLength={60} />
      <AmountInput label="Initial amount" value={amount} onChange={setAmount} error={amountError} allowNegative />
      {initial?.hasEntries ? (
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
