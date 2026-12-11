import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";
import { font, radius, spacing, useAppTheme } from "@/shared/theme/theme";

import { AmountInput, useAmountParser, useMinorToInput } from "./AmountInput";
import { Button, ErrorText, Muted, TextField } from "./controls";
import { DateTimeField } from "./DateTimeField";
import { FloatingCard } from "./FloatingCard";
import { useFormatMoney } from "./MoneyText";
import { NegativeBalanceWarning } from "./NegativeBalanceWarning";
import { SelectField, type SelectOption } from "./Pickers";

export interface MovementValues {
  amountMinor: number | null;
  accountId: number | null;
  occurredAt: number;
  note: string;
}

export interface AccountChoice {
  id: number;
  name: string;
  icon: string;
  color: string;
  balanceMinor: number;
  /** Credit accounts can only be spent or transferred from. Missing = regular. */
  kind?: "cash" | "credit";
}

/**
 * The payment / deposit / withdraw floating card: amount, account, date and
 * time, note (product spec §7–8). `maxMinor` adds a "full amount" shortcut.
 * Pass `initial` to edit an existing movement. `outflow` means money leaves the
 * account, which enables the negative-balance warning.
 */
export function MovementForm({
  title,
  intro,
  accountLabel,
  accounts,
  defaultAccountId,
  maxMinor,
  maxLabel,
  fixedAmountMinor,
  suggestedAmountMinor,
  submitLabel,
  pending,
  error,
  onSubmit,
  initial,
  outflow,
  hint,
}: {
  title: string;
  intro?: string;
  accountLabel: string;
  accounts: AccountChoice[];
  defaultAccountId?: number | null;
  maxMinor?: number;
  maxLabel?: string;
  /** When set, the amount is not editable (e.g. "Withdraw everything"). */
  fixedAmountMinor?: number;
  /** New movement: amount filled in to start with (e.g. the installment due). */
  suggestedAmountMinor?: number | null;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  /** Resolve `true` when saved; the card then closes. */
  onSubmit: (values: MovementValues) => Promise<boolean>;
  initial?: MovementValues;
  outflow?: boolean;
  /** Live note about the typed amount, shown under it. */
  hint?: (amountMinor: number) => string | null;
}) {
  const { colors } = useAppTheme();
  const formatMoney = useFormatMoney();
  const toInput = useMinorToInput();
  const parse = useAmountParser();
  const [amount, setAmount] = useState(
    initial?.amountMinor ? toInput(initial.amountMinor) : suggestedAmountMinor ? toInput(suggestedAmountMinor) : "",
  );
  const usableDefault = accounts.some((account) => account.id === defaultAccountId) ? defaultAccountId ?? null : null;
  const [accountId, setAccountId] = useState<number | null>(
    initial ? initial.accountId : (usableDefault ?? accounts[0]?.id ?? null),
  );
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const [note, setNote] = useState(initial?.note ?? "");
  const [snapshot] = useState(() => ({ amount, accountId, occurredAt, note }));
  const { leave } = useDiscardGuard(isDirty({ amount, accountId, occurredAt, note }, snapshot));

  const options: SelectOption<number>[] = accounts.map((account) => ({
    value: account.id,
    label: account.name,
    description: formatMoney(account.balanceMinor),
    icon: account.icon,
    color: account.color,
  }));
  const amountMinor = fixedAmountMinor ?? parse(amount);
  const hintText = amountMinor ? hint?.(amountMinor) : null;
  const canSubmit = amountMinor !== null && amountMinor > 0 && accountId !== null && !pending;
  const submit = async () => {
    if (await onSubmit({ amountMinor, accountId, occurredAt, note })) leave();
  };
  // When editing, the old amount already left the same account; add it back first.
  const selected = accounts.find((account) => account.id === accountId);
  const reclaimed = initial && initial.accountId === accountId && initial.amountMinor ? initial.amountMinor : 0;

  return (
    <FloatingCard
      title={title}
      footer={<Button label={submitLabel} onPress={() => void submit()} disabled={!canSubmit} loading={pending} />}
    >
      {intro ? <Muted>{intro}</Muted> : null}
      {fixedAmountMinor !== undefined ? (
        <View style={{ gap: spacing.xs }}>
          <Muted>Amount</Muted>
          <Text style={{ color: colors.text, fontSize: font.large, fontWeight: "800" }}>{formatMoney(fixedAmountMinor)}</Text>
        </View>
      ) : (
        <>
          <AmountInput label="Amount" value={amount} onChange={setAmount} autoFocus />
          {maxMinor !== undefined && maxMinor > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAmount(toInput(maxMinor))}
              style={{ alignSelf: "flex-start", backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}
            >
              <Text style={{ color: colors.primary, fontWeight: "700", fontSize: font.small }}>
                {maxLabel ?? "Full amount"}: {formatMoney(maxMinor)}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
      {hintText ? <Muted style={{ color: colors.text }}>{hintText}</Muted> : null}
      <SelectField
        label={accountLabel}
        value={accountId}
        options={options}
        onChange={setAccountId}
        emptyMessage="Add an account first."
      />
      {outflow && selected && amountMinor ? (
        <NegativeBalanceWarning accountName={selected.name} resultMinor={selected.balanceMinor + reclaimed - amountMinor} />
      ) : null}
      <DateTimeField value={occurredAt} onChange={setOccurredAt} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />
      <ErrorText message={error} />
    </FloatingCard>
  );
}
