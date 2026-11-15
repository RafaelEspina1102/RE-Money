import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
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
      intro="Credit payments reduce what you owe. They are not counted as expenses."
      accountLabel="Pay from account"
      accounts={accounts}
      maxMinor={edit ? data.outstandingMinor + edit.values.amountMinor! : data.outstandingMinor}
      maxLabel="Remaining"
      submitLabel={edit ? "Save" : "Pay"}
      pending={pay.pending || update.pending}
      error={pay.error ?? update.error}
      onSubmit={submit}
      initial={edit?.values}
      outflow
    />
  );
}
