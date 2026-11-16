import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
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
  const verb = borrowed ? "Pay" : "Collect";
  return (
    <MovementForm
      title={edit ? `Edit ${borrowed ? "repayment" : "collection"} · ${data.name}` : borrowed ? `Pay ${data.name}` : `Collect from ${data.name}`}
      intro={
        borrowed
          ? "Repayments reduce what you owe. You can pay more than what's left (e.g. interest). They are not counted as expenses."
          : "Collections reduce what you're owed. You can receive more than what's left (e.g. interest). They are not counted as income."
      }
      accountLabel={borrowed ? "Pay from account" : "Receive into account"}
      accounts={accounts}
      maxMinor={edit ? undefined : data.outstandingMinor}
      maxLabel="Remaining"
      submitLabel={edit ? "Save" : verb}
      pending={pay.pending || update.pending}
      error={pay.error ?? update.error}
      onSubmit={submit}
      initial={edit?.values}
      outflow={borrowed}
    />
  );
}
