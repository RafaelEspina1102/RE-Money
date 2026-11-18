import { useLocalSearchParams } from "expo-router";

import { useAccountOptions } from "@/features/accounts/hooks/useAccounts";
import { CreditPaymentCard } from "@/features/credits/components/CreditPaymentCard";
import { DebtPaymentCard } from "@/features/debts/components/DebtPaymentCard";
import { useMovementFormValues } from "@/features/transactions/hooks/useTransactions";

/** Pay/collect a debt or pay a credit; with `txId`, edit an existing payment. */
export default function PaymentRoute() {
  const { id, kind, txId } = useLocalSearchParams<{ id?: string; kind: "debt" | "credit"; txId?: string }>();
  const accounts = useAccountOptions("cash");
  const movement = useMovementFormValues(txId ? Number(txId) : null);
  if (txId && !movement.data) return null;
  const values = movement.data;
  const edit = values
    ? { transactionId: values.transactionId, values: { amountMinor: values.amountMinor, accountId: values.accountId, occurredAt: values.occurredAt, note: values.note } }
    : undefined;
  if (kind === "credit") {
    return <CreditPaymentCard id={values?.creditId ?? Number(id)} accounts={accounts.data ?? []} edit={edit} />;
  }
  return <DebtPaymentCard id={values?.debtId ?? Number(id)} accounts={accounts.data ?? []} edit={edit} />;
}

export { ScreenErrorBoundary as ErrorBoundary } from "@/shared/components/ErrorFallback";
