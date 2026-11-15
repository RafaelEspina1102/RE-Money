import { Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { type AccountChoice, MovementForm, type MovementValues } from "@/shared/components/MovementForm";

import {
  useRecordSavingsDeposit,
  useRecordSavingsWithdrawal,
  useSavingsDetail,
  useUpdateSavingsMovement,
  useWithdrawEverything,
} from "../hooks/useSavings";

export type SavingsTransferMode = "deposit" | "withdraw" | "withdraw-all";

export function SavingsTransferCard({
  id,
  mode,
  accounts,
  edit,
}: {
  id: number;
  mode: SavingsTransferMode;
  accounts: AccountChoice[];
  /** Edit an existing deposit/withdrawal instead of adding one. */
  edit?: { transactionId: number; values: MovementValues };
}) {
  const { data } = useSavingsDetail(id);
  const deposit = useRecordSavingsDeposit();
  const withdraw = useRecordSavingsWithdrawal();
  const withdrawAll = useWithdrawEverything();
  const update = useUpdateSavingsMovement();
  if (!data) {
    return (
      <FloatingCard title="Savings">
        <Muted>This goal no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const mutation = edit ? update : mode === "deposit" ? deposit : mode === "withdraw" ? withdraw : withdrawAll;
  const submit = async (values: MovementValues) => {
    const result = edit
      ? await update.mutate(edit.transactionId, values)
      : mode === "deposit"
        ? await deposit.mutate(id, values)
        : mode === "withdraw"
          ? await withdraw.mutate(id, values)
          : await withdrawAll.mutate(id, values);
    return result.ok;
  };
  const common = {
    accounts,
    defaultAccountId: data.accountId,
    pending: mutation.pending,
    error: mutation.error,
    onSubmit: submit,
    initial: edit?.values,
  };
  const editAmount = edit?.values.amountMinor ?? 0;
  if (mode === "deposit") {
    return (
      <MovementForm
        {...common}
        title={edit ? `Edit deposit · ${data.name}` : `Deposit to ${data.name}`}
        intro="Moves money from an account into this goal. It is not an expense."
        accountLabel="Take from account"
        maxMinor={edit ? undefined : data.remainingMinor}
        maxLabel="Remaining to goal"
        submitLabel={edit ? "Save" : "Deposit"}
        outflow
      />
    );
  }
  if (mode === "withdraw") {
    return (
      <MovementForm
        {...common}
        title={edit ? `Edit withdrawal · ${data.name}` : `Withdraw from ${data.name}`}
        intro="Gives the money back to an account. It is not income."
        accountLabel="Give back to account"
        maxMinor={data.progressMinor + editAmount}
        maxLabel="Saved"
        submitLabel={edit ? "Save" : "Withdraw"}
      />
    );
  }
  return (
    <MovementForm
      {...common}
      title={`Complete ${data.name}`}
      intro="Withdraws everything saved and closes the goal. It stays in Completed."
      accountLabel="Give back to account"
      fixedAmountMinor={data.progressMinor}
      submitLabel="Withdraw everything"
    />
  );
}
