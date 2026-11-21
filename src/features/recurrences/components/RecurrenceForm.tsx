import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { EntryForm, type CategoryChoice } from "@/shared/components/EntryForm";
import type { AccountChoice } from "@/shared/components/MovementForm";
import { isDirty } from "@/shared/hooks/useDiscardGuard";
import { findForeignCurrency } from "@/shared/lib/currency";
import { spacing } from "@/shared/theme/theme";

import { useCreateRecurrence, useDeleteRecurrence, useRunRecurrences, useUpdateRecurrence } from "../hooks/useRecurrences";
import { CurrencyPicker } from "./CurrencyPicker";
import type { RecurrenceForm as RecurrenceFormValues } from "../services/recurrenceService";
import { isRepeatValid, parseInterval, RepeatFields, type RepeatValue } from "./RepeatFields";

export type RecurrenceKind = "transaction" | "transfer";

/**
 * Add/edit a recurrence. It's the same screen as adding an expense, plus the
 * required "Repeats" choice (every N days, monthly, yearly).
 */
export function RecurrenceForm({
  initial,
  kind,
  accounts,
  incomeCategories,
  expenseCategories,
}: {
  initial: RecurrenceFormValues | null;
  kind: RecurrenceKind;
  accounts: AccountChoice[];
  incomeCategories: CategoryChoice[];
  expenseCategories: CategoryChoice[];
}) {
  const create = useCreateRecurrence();
  const update = useUpdateRecurrence();
  const remove = useDeleteRecurrence();
  const sync = useRunRecurrences();
  const [initialCurrency] = useState<string | null>(initial?.currencyCode ?? null);
  const [currencyCode, setCurrencyCode] = useState<string | null>(initialCurrency);
  const foreign = findForeignCurrency(currencyCode);
  const [initialRepeat] = useState<RepeatValue>(() => ({
    cycle: initial?.cycle ?? null,
    intervalText: String(initial?.interval ?? 1),
    weekday: initial?.weekday ?? null,
    monthDay: initial?.monthDay ?? null,
    month: initial?.month ?? null,
    endDate: initial?.endDate ?? null,
  }));
  const [repeat, setRepeat] = useState<RepeatValue>(initialRepeat);
  const transfer = initial ? initial.type === "transfer" : kind === "transfer";

  const confirmDelete = () => {
    if (!initial) return;
    Alert.alert(
      "Delete this recurrence?",
      "No more transactions will be added. Transactions it already added stay in Records.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await remove.mutate(initial.id);
            if (result.ok) router.back();
          },
        },
      ],
    );
  };

  return (
    <EntryForm
      title={initial ? "Edit recurrence" : transfer ? "New recurring transfer" : "New recurring transaction"}
      initial={
        initial
          ? {
              type: initial.type,
              amountMinor: initial.amountMinor,
              accountId: initial.accountId,
              toAccountId: initial.toAccountId,
              categoryId: initial.categoryId,
              occurredAt: initial.startAt,
              note: initial.note,
            }
          : null
      }
      accounts={accounts}
      incomeCategories={incomeCategories}
      expenseCategories={expenseCategories}
      allowedTypes={transfer ? ["transfer"] : ["income", "expense"]}
      typeLocked={initial !== null}
      initialAffectsBalance={false}
      dateLabel="Starts on"
      amountCurrency={foreign ? { symbol: `${foreign.code} `, exponent: foreign.exponent } : null}
      renderAmountAccessory={
        transfer ? undefined : (amountMinor) => <CurrencyPicker value={currencyCode} onChange={setCurrencyCode} amountMinor={amountMinor} />
      }
      extraValid={isRepeatValid(repeat)}
      extraDirty={isDirty(repeat, initialRepeat) || currencyCode !== initialCurrency}
      extra={
        <View style={{ gap: spacing.md }}>
          <RepeatFields value={repeat} onChange={setRepeat} />
          {initial ? (
            <>
              <Muted>
                Changes apply to future occurrences. Transactions already added stay as they are; edit those in Records.
              </Muted>
              <Button label="Delete recurrence" variant="danger" onPress={confirmDelete} loading={remove.pending} />
              <ErrorText message={remove.error} />
            </>
          ) : null}
        </View>
      }
      pending={create.pending || update.pending}
      error={create.error ?? update.error}
      onSubmit={async (values) => {
        const input = {
          type: values.type,
          amountMinor: values.amountMinor,
          accountId: values.accountId,
          toAccountId: values.toAccountId,
          categoryId: values.categoryId,
          note: values.note,
          startAt: values.occurredAt,
          cycle: repeat.cycle,
          interval: parseInterval(repeat.intervalText),
          weekday: repeat.cycle === "weekly" ? repeat.weekday : null,
          monthDay: repeat.cycle === "monthly" || repeat.cycle === "yearly" ? repeat.monthDay : null,
          month: repeat.cycle === "yearly" ? repeat.month : null,
          endDate: repeat.endDate,
          currencyCode: transfer ? null : currencyCode,
        };
        const result = initial ? await update.mutate(initial.id, input) : await create.mutate(input);
        // Foreign occurrences may need a rate download before they can be created.
        if (result.ok && input.currencyCode) void sync.mutate({});
        return result.ok;
      }}
    />
  );
}
