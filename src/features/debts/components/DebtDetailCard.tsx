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
  useDebtDetail,
  useDeleteDebtPayment,
  useDeleteDebtWithHistory,
  useSetDebtArchived,
} from "../hooks/useDebts";

export function DebtDetailCard({ id }: { id: number }) {
  const { data } = useDebtDetail(id);
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const formatMoney = useFormatMoney();
  const deletePayment = useDeleteDebtPayment();
  const archive = useSetDebtArchived();
  const destroy = useDeleteDebtWithHistory();
  if (!data) {
    return (
      <FloatingCard title="Debt">
        <Muted>This debt no longer exists.</Muted>
      </FloatingCard>
    );
  }
  const borrowed = data.direction === "borrowed";
  const tone = borrowed ? "expense" : "income";
  const confirmDelete = () =>
    Alert.alert(
      "Delete debt and its history?",
      "The debt and every linked record (including payments) are removed, and account balances are restored. Archive it instead to keep the history.",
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
          <Button label="Edit" onPress={() => router.replace({ pathname: "/debt", params: { id: String(id) } })} />
        </>
      }
    >
      <Muted>{borrowed ? "I borrowed" : "I lent"} · since {formatLocalDate(data.startDate, currency.locale)}</Muted>
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>Amount</Text>
        <MoneyText minor={data.principalMinor} tone={tone} sign="never" style={styles.amount} />
      </View>
      {data.plan && data.plan.interestMinor > 0 ? (
        <View style={styles.line}>
          <Text style={{ color: colors.textMuted }}>Total {borrowed ? "to pay" : "to receive"} (with interest)</Text>
          <MoneyText minor={data.totalMinor} tone={tone} sign="never" style={styles.amount} />
        </View>
      ) : null}
      <View style={styles.line}>
        <Text style={{ color: colors.textMuted }}>{borrowed ? "Paid" : "Collected"}</Text>
        <MoneyText minor={data.paidMinor} style={styles.amount} />
      </View>
      <ProgressBar ratio={data.totalMinor ? data.paidMinor / data.totalMinor : 0} color={borrowed ? colors.expense : colors.income} />
      <View style={styles.line}>
        <Text style={{ color: colors.text, fontWeight: "700" }}>{data.settled ? "Settled" : "Left to settle"}</Text>
        <MoneyText minor={data.outstandingMinor} style={styles.amount} />
      </View>
      {data.overpaidMinor > 0 ? (
        <>
          <View style={styles.line}>
            <Text style={{ color: colors.textMuted }}>
              {data.plan
                ? borrowed
                  ? "Paid more than the total"
                  : "Received more than the total"
                : borrowed
                  ? "Paid more than borrowed"
                  : "Received more than lent"}
            </Text>
            <MoneyText minor={data.overpaidMinor} tone={tone} style={styles.amount} />
          </View>
          <Muted>
            Counted as {borrowed ? "an expense" : "income"} under {data.extraCategoryName}.
          </Muted>
        </>
      ) : null}
      {data.dueDate && !data.plan ? (
        <Muted style={data.overdue ? { color: colors.expense } : undefined}>
          {data.overdue ? "Past deadline since" : "Deadline"} {formatLocalDate(data.dueDate, currency.locale)}
        </Muted>
      ) : null}
      {data.accountName ? <Muted>Linked account: {data.accountName}</Muted> : null}
      {data.note ? <Muted>{data.note}</Muted> : null}
      {/* Still available once settled: paying/collecting more is allowed (e.g. interest). */}
      {!data.archived ? (
        <Button
          label={data.settled ? (borrowed ? "Pay extra" : "Collect extra") : borrowed ? "Pay" : "Collect"}
          variant="secondary"
          onPress={() => router.push({ pathname: "/payment", params: { kind: "debt", id: String(id) } })}
        />
      ) : null}
      {data.plan ? (
        <InstallmentSchedule plan={data.plan} paidMinor={data.paidMinor} today={todayLocalDate()} receiving={!borrowed} />
      ) : null}
      <SectionHeader title="History" />
      <MovementHistory
        items={data.movements.map((movement) => ({
          ...movement,
          detail:
            movement.extraMinor > 0
              ? `${formatMoney(movement.extraMinor)} of this is ${borrowed ? "an expense" : "income"} (${data.extraCategoryName})`
              : null,
          tone: movement.type === "debt_borrow" || movement.type === "debt_collect" ? "income" : "expense",
        }))}
        onDelete={(transactionId) => void deletePayment.mutate(transactionId)}
        onEdit={(item) =>
          item.deletable
            ? router.push({ pathname: "/payment", params: { kind: "debt", txId: String(item.transactionId) } })
            : // The original borrowing/lending is changed by editing the debt itself.
              router.replace({ pathname: "/debt", params: { id: String(id) } })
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
