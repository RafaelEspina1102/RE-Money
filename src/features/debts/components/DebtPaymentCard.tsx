import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { type AccountChoice, MovementForm, type MovementValues } from "@/shared/components/MovementForm";

import { useDebtDetail, useRecordDebtPayment, useUpdateDebtPayment } from "../hooks/useDebts";

/** Pay/collect a debt, or edit an existing repayment/collection (`edit`). */
export function DebtPaymentCard({
  id,
  accounts,
  edit,
}: {
  id: number;
  accounts: AccountChoice[];
  edit?: { transactionId: number; values: MovementValues };
}) {
  const { data } = useDebtDetail(id);
  const formatMoney = useFormatMoney();
  const pay = useRecordDebtPayment();
  const update = useUpdateDebtPayment();
  if (!data) {
    return (
      <FloatingCard title="Payment">
        <Muted>This debt no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const borrowed = data.direction === "borrowed";
  const submit = async (values: MovementValues) =>
    (edit ? await update.mutate(edit.transactionId, values) : await pay.mutate(id, values)).ok;
  const countsAs = `${borrowed ? "an expense" : "income"} (${data.extraCategoryName})`;
  const hint = (amountMinor: number) => {
    // Total paid after saving; an edited payment replaces its old amount.
    const paid = data.paidMinor - (edit?.values.amountMinor ?? 0) + amountMinor;
    const total = Math.max(paid - data.totalMinor, 0);
    if (edit) {
      return total > 0
        ? `In total you will have ${borrowed ? "paid" : "received"} ${formatMoney(total)} more than ${data.plan ? "the total" : `you ${borrowed ? "borrowed" : "lent"}`}. That counts as ${countsAs}.`
        : null;
    }
    const added = total - data.overpaidMinor;
    return added > 0 ? `${formatMoney(added)} is more than what's left. It will count as ${countsAs}.` : null;
  };
  const verb = borrowed ? "Pay" : "Collect";
  return (
    <MovementForm
      title={edit ? `Edit ${borrowed ? "repayment" : "collection"} · ${data.name}` : borrowed ? `Pay ${data.name}` : `Collect from ${data.name}`}
      intro={
        data.plan && !edit
          ? `Installment ${data.plan.paidCount + 1} of ${data.plan.count}${
              data.plan.next ? `: ${formatMoney(data.plan.next.dueMinor)} due` : ""
            }. You can change the amount.${
              data.plan.interestMinor > 0
                ? ` Each payment's share of the interest counts as ${borrowed ? "an expense" : "income"}.`
                : ""
            }`
          : borrowed
            ? "Repayments reduce what you owe and are not expenses. If you pay more than what's left (e.g. interest), the extra is counted as an expense."
            : "Collections reduce what you're owed and are not income. If you receive more than what's left (e.g. interest), the extra is counted as income."
      }
      accountLabel={borrowed ? "Pay from account" : "Receive into account"}
      accounts={accounts}
      maxMinor={edit ? undefined : data.outstandingMinor}
      suggestedAmountMinor={edit ? null : (data.plan?.next?.dueMinor ?? null)}
      maxLabel="Remaining"
      submitLabel={edit ? "Save" : verb}
      pending={pay.pending || update.pending}
      error={pay.error ?? update.error}
      onSubmit={submit}
      initial={edit?.values}
      outflow={borrowed}
      hint={hint}
    />
  );
}
