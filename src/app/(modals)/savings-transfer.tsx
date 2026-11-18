import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { SavingsTransferCard, type SavingsTransferMode } from "@/features/savings/components/SavingsTransferCard";
import { useMovementFormValues } from "@/features/transactions/hooks/useTransactions";

/** Deposit / withdraw / withdraw everything; with `txId`, edit an existing movement. */
export default function SavingsTransferRoute() {
  const { id, mode, txId } = useLocalSearchParams<{ id?: string; mode?: SavingsTransferMode; txId?: string }>();
  const accounts = useAccountOptions("cash");
  const movement = useMovementFormValues(txId ? Number(txId) : null);
  if (txId && !movement.data) return null;
  const values = movement.data;
  if (values) {
    return (
      <SavingsTransferCard
        id={values.savingsGoalId ?? -1}
        mode={values.type === "savings_withdraw" ? "withdraw" : "deposit"}
        accounts={accounts.data ?? []}
        edit={{
          transactionId: values.transactionId,
          values: { amountMinor: values.amountMinor, accountId: values.accountId, occurredAt: values.occurredAt, note: values.note },
        }}
      />
    );
  }
  const safeMode: SavingsTransferMode = mode === "withdraw" || mode === "withdraw-all" ? mode : "deposit";
  return <SavingsTransferCard id={Number(id)} mode={safeMode} accounts={accounts.data ?? []} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
