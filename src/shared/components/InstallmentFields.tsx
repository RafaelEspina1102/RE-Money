import { useCurrency } from "@/providers/SettingsProvider";
import { formatLocalDate } from "@/shared/lib/dates";
import { installmentSchedule, MAX_INSTALLMENTS, MIN_INSTALLMENTS } from "@/shared/lib/installments";
import type { PlanInput } from "@/shared/lib/validation";

import { AmountInput, useAmountParser, useMinorToInput } from "./AmountInput";
import { Muted, SwitchRow, TextField } from "./controls";
import { DateField } from "./DateTimeField";
import { useFormatMoney } from "./MoneyText";

/** Form state of an installment plan. `total` empty = the amount (0%). */
export interface InstallmentState {
  enabled: boolean;
  count: string;
  total: string;
}

/** Initial state from a saved plan (or none). */
export function useInitialInstallments() {
  const toInput = useMinorToInput();
  return (saved?: { installmentCount: number | null; totalMinor: number | null } | null): InstallmentState => ({
    enabled: (saved?.installmentCount ?? null) !== null,
    count: saved?.installmentCount ? String(saved.installmentCount) : "12",
    total: saved?.totalMinor ? toInput(saved.totalMinor) : "",
  });
}

/** The plan to send to a service, or null when the switch is off. Invalid numbers go through as null so the service explains. */
export function useInstallmentPlan() {
  const parse = useAmountParser();
  return (state: InstallmentState): PlanInput | null => {
    if (!state.enabled) return null;
    const count = Number(state.count.trim());
    return {
      count: state.count.trim() && Number.isInteger(count) ? count : null,
      // A total that isn't a number goes through as NaN so the service rejects it (empty = the amount).
      totalMinor: state.total.trim() ? (parse(state.total) ?? Number.NaN) : null,
    };
  };
}

/**
 * "Pay in installments" (owner decision 2026-12-11): number of months, first due date,
 * and the total to pay (empty = the amount, 0%). Anything above the amount is interest,
 * counted as expense (or income when lending) a share in each payment.
 * The first due date is the form's own deadline value, passed in.
 */
export function InstallmentFields({
  state,
  onChange,
  amountMinor,
  firstDue,
  onFirstDueChange,
  receiving = false,
  error,
}: {
  state: InstallmentState;
  onChange: (state: InstallmentState) => void;
  /** The amount / price, or null while it isn't a valid number. */
  amountMinor: number | null;
  firstDue: string | null;
  onFirstDueChange: (date: string | null) => void;
  /** Lending: installments are received and interest is income. */
  receiving?: boolean;
  error?: string | null;
}) {
  const currency = useCurrency();
  const formatMoney = useFormatMoney();
  const parse = useAmountParser();
  const count = Number(state.count.trim());
  const countOk = Number.isInteger(count) && count >= MIN_INSTALLMENTS && count <= MAX_INSTALLMENTS;
  const typedTotal = state.total.trim() ? parse(state.total) : null;
  const total = typedTotal ?? amountMinor;
  const interest = total !== null && amountMinor !== null ? total - amountMinor : null;
  const schedule = countOk && total !== null && total > 0 && firstDue ? installmentSchedule(total, count, firstDue) : null;
  const first = schedule?.[0];
  const regular = schedule?.[1] ?? first;
  const last = schedule?.[schedule.length - 1];

  return (
    <>
      <SwitchRow
        label={receiving ? "Received in installments" : "Pay in installments"}
        description="Monthly installments, each with its own due date and reminder."
        value={state.enabled}
        onChange={(enabled) => onChange({ ...state, enabled })}
      />
      {state.enabled ? (
        <>
          <TextField
            label="Number of months"
            value={state.count}
            onChangeText={(text) => onChange({ ...state, count: text.replace(/[^0-9]/g, "") })}
            keyboardType="number-pad"
            maxLength={3}
            error={state.count && !countOk ? `Enter ${MIN_INSTALLMENTS} to ${MAX_INSTALLMENTS}.` : error}
          />
          <DateField label="First installment due" value={firstDue} onChange={onFirstDueChange} />
          <AmountInput
            label="Total to pay (optional)"
            value={state.total}
            onChange={(text) => onChange({ ...state, total: text })}
          />
          <Muted>
            {interest !== null && interest > 0
              ? `Interest ${formatMoney(interest)}: counted as ${receiving ? "income" : "an expense"}, a share in each installment.`
              : interest !== null && interest < 0
                ? "The total can't be less than the amount."
                : "Leave the total empty for 0% (the amount split evenly)."}
          </Muted>
          {schedule && first && regular && last ? (
            <Muted>
              {count} × {formatMoney(regular.amountMinor)}
              {first.amountMinor !== regular.amountMinor ? ` (first ${formatMoney(first.amountMinor)})` : ""} · last on{" "}
              {formatLocalDate(last.dueDate, currency.locale)}
            </Muted>
          ) : null}
        </>
      ) : null}
    </>
  );
}
