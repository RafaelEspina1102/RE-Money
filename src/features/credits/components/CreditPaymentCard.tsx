import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { useFormatMoney } from "@/shared/components/MoneyText";
import { type AccountChoice, MovementForm, type MovementValues } from "@/shared/components/MovementForm";

import { useCreditDetail, useRecordCreditPayment, useUpdateCreditPayment } from "../hooks/useCredits";

export function CreditPaymentCard({
  id,
  accounts,
  edit,
}: {
  id: number;
  accounts: AccountChoice[];
  edit?: { transactionId: number; values: MovementValues };
}) {
  const { data } = useCreditDetail(id);
  const formatMoney = useFormatMoney();
  const pay = useRecordCreditPayment();
  const update = useUpdateCreditPayment();
  if (!data) {
    return (
      <FloatingCard title="Payment">
        <Muted>This credit no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const submit = async (values: MovementValues) =>
    (edit ? await update.mutate(edit.transactionId, values) : await pay.mutate(id, values)).ok;
  return (
    <MovementForm
      title={edit ? `Edit payment · ${data.name}` : `Pay ${data.name}`}
      intro={
        data.plan && !edit
          ? `Installment ${data.plan.paidCount + 1} of ${data.plan.count}${
              data.plan.next ? `: ${formatMoney(data.plan.next.dueMinor)} due` : ""
            }. You can change the amount.${
              data.plan.interestMinor > 0 ? " Each payment's share of the interest counts as an expense." : ""
            }`
          : "Credit payments reduce what you owe. They are not counted as expenses."
      }
      accountLabel="Pay from account"
      accounts={accounts}
      maxMinor={edit ? data.outstandingMinor + edit.values.amountMinor! : data.outstandingMinor}
      maxLabel="Remaining"
      suggestedAmountMinor={edit ? null : (data.plan?.next?.dueMinor ?? null)}
      submitLabel={edit ? "Save" : "Pay"}
      pending={pay.pending || update.pending}
      error={pay.error ?? update.error}
      onSubmit={submit}
      initial={edit?.values}
      outflow
    />
  );
}
