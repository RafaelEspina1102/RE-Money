import { router } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, ErrorText, Muted, SectionHeader } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { MoneyText, useFormatMoney } from "@/shared/components/MoneyText";
import { MovementHistory } from "@/shared/components/MovementHistory";
import { ProgressBar } from "@/shared/components/ProgressBar";
import { InstallmentSchedule } from "@/shared/components/InstallmentSchedule";
import { formatLocalDate, todayLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import {
  useCreditDetail,
  useDeleteCreditPayment,
  useDeleteCreditWithHistory,
  useSetCreditArchived,
} from "../hooks/useCredits";

export function CreditDetailCard({ id }: { id: number }) {
  const { data } = useCreditDetail(id);
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const formatMoney = useFormatMoney();
  const deletePayment = useDeleteCreditPayment();
  const archive = useSetCreditArchived();
  const destroy = useDeleteCreditWithHistory();
  if (!data) {
    return (
      <FloatingCard title="Credit">
        <Muted>This credit no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const confirmDelete = () =>
    Alert.alert(
      "Delete credit and its payments?",
      data.accountName
        ? `The credit, its ${data.source ?? "expense"} from ${data.accountName} and all its payments are removed, and account balances are restored.`
        : "The credit and all its payment records are removed, and account balances are restored.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: async () => {
            const result = await destroy.mutate(id);
            if (result.ok) router.back();
          },
        },
      ],
    );
  return (
    <FloatingCard
      title={data.name}
      footer={
        <>
          <Button label="Delete" variant="danger" onPress={confirmDelete} />
          <Button label={data.archived ? "Unarchive" : "Archive"} variant="secondary" onPress={() => void archive.mutate(id, !data.archived)} />
          <Button label="Edit" onPress={() => router.replace({ pathname: "/credit", params: { id: String(id) } })} />
        </>
      }
    >
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>{data.plan && data.plan.interestMinor > 0 ? "Price" : "Amount to be paid"}</Text>
        <MoneyText minor={data.owedMinor} tone="expense" sign="never" style={styles.amount} />
      </View>
      {data.plan && data.plan.interestMinor > 0 ? (
        <View style={styles.line}>
          <Text style={{ color: colors.textMuted }}>Total to pay (with interest)</Text>
          <MoneyText minor={data.totalMinor} tone="expense" sign="never" style={styles.amount} />
        </View>
      ) : null}
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>Paid</Text>
        <MoneyText minor={data.paidMinor} style={styles.amount} />
      </View>
      <ProgressBar ratio={data.totalMinor ? data.paidMinor / data.totalMinor : 0} color={colors.expense} />
      <View style={styles.line}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>{data.settled ? "Paid off" : "Left to pay"}</Text>
        <MoneyText minor={data.outstandingMinor} style={styles.amount} />
      </View>
      {data.dueDate && !data.plan ? (
        <Muted style={data.overdue ? { color: colors.expense } : undefined}>
          {data.overdue ? "Past deadline since" : "Deadline"} {formatLocalDate(data.dueDate, currency.locale)}
        </Muted>
      ) : null}
      {data.accountName ? (
        <Muted>
          {data.source === "transfer" ? "Transferred" : "Spent"} from {data.accountName}. Payments give the credit back
          to it.
        </Muted>
      ) : null}
      {data.note ? <Muted>{data.note}</Muted> : null}
      {!data.settled && !data.archived ? (
        <Button
          label="Pay"
          variant="secondary"
          onPress={() => router.push({ pathname: "/payment", params: { kind: "credit", id: String(id) } })}
        />
      ) : null}
      {data.plan ? <InstallmentSchedule plan={data.plan} paidMinor={data.paidMinor} today={todayLocalDate()} /> : null}
      <SectionHeader title={data.accountName ? "History" : "Payments"} />
      <MovementHistory
        items={data.movements.map((movement) => ({
          ...movement,
          tone: "expense" as const,
          detail:
            movement.interestMinor > 0 ? `${formatMoney(movement.interestMinor)} of this is interest (an expense)` : null,
        }))}
        onDelete={(transactionId) => void deletePayment.mutate(transactionId)}
        onEdit={(item) =>
          data.movements.find((movement) => movement.transactionId === item.transactionId)?.isSource
            ? router.replace({ pathname: "/credit", params: { id: String(id) } })
            : router.push({ pathname: "/payment", params: { kind: "credit", txId: String(item.transactionId) } })
        }
      />
      <ErrorText message={deletePayment.error ?? archive.error ?? destroy.error} />
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md },
  amount: { fontSize: font.body, fontWeight: "700" },
});
