import { router } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, ErrorText, Muted } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatDateTime, formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useDeleteTransaction, useRecordDetail } from "../hooks/useTransactions";
import { type RecordPart, TYPE_LABELS } from "../services/recordsService";

const OWNER_LABEL = { debt: "Debt", credit: "Credit", savings: "Savings" } as const;

export function RecordDetailCard({ id, part }: { id: number; part?: RecordPart }) {
  const { data, error } = useRecordDetail(id, part);
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const remove = useDeleteTransaction();

  if (!data) {
    return (
      <FloatingCard title="Record">
        <Muted>{error ? "This record no longer exists." : "Loading…"}</Muted>
      </FloatingCard>
    );
  }

  const confirmDelete = () =>
    Alert.alert(
      "Delete this record?",
      "The amount is returned to the account, and it disappears from analysis and budgets.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await remove.mutate(id);
            if (result.ok) router.back();
          },
        },
      ],
    );

  const openOwner = () => {
    if (!data.linked) return;
    if (data.linked.owner === "savings") {
      router.replace({ pathname: "/savings-detail", params: { id: String(data.linked.id) } });
    } else {
      router.replace({
        pathname: "/debt-detail",
        params: { id: String(data.linked.id), kind: data.linked.owner },
      });
    }
  };

  const title = data.categoryParentName ? `${data.categoryParentName} › ${data.title}` : data.title;

  return (
    <FloatingCard
      title={TYPE_LABELS[data.type]}
      footer={
        data.editable ? (
          <>
            <Button label="Delete" variant="danger" onPress={confirmDelete} loading={remove.pending} />
            <Button
              label="Edit"
              onPress={() => router.replace({ pathname: "/transaction", params: { id: String(id) } })}
            />
          </>
        ) : data.linked ? (
          <Button label={`Open in ${OWNER_LABEL[data.linked.owner]}`} onPress={openOwner} />
        ) : null
      }
    >
      <View style={styles.hero}>
        <IconBadge name={data.icon} color={data.color} size={52} />
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {data.tone === "neutral" ? (
          <MoneyText minor={data.signedMinor || data.amountMinor} tone="neutral" sign={data.signedMinor ? "always" : "auto"} style={styles.amount} />
        ) : (
          <MoneyText minor={data.amountMinor} tone={data.tone} style={styles.amount} />
        )}
      </View>
      {data.entries.map((entry, index) => (
        <View key={index} style={styles.line}>
          <Muted>{entry.amountMinor < 0 ? "From account" : "To account"}</Muted>
          <Text style={{ color: colors.text, fontSize: font.body }}>{entry.accountName}</Text>
        </View>
      ))}
      <View style={styles.line}>
        <Muted>Date</Muted>
        <Text style={{ color: colors.text, fontSize: font.body }}>{formatDateTime(data.occurredAt, currency.locale)}</Text>
      </View>
      {data.note ? (
        <View style={styles.line}>
          <Muted>Note</Muted>
          <Text style={{ color: colors.text, fontSize: font.body, flexShrink: 1, textAlign: "right" }}>{data.note}</Text>
        </View>
      ) : null}
      {data.foreign ? (
        <>
          <View style={styles.line}>
            <Muted>Original amount</Muted>
            <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>{data.foreign.label}</Text>
          </View>
          <View style={styles.line}>
            <Muted>Exchange rate</Muted>
            <Text style={{ color: colors.text, fontSize: font.body }}>
              {data.foreign.rateLabel} ({formatLocalDate(data.foreign.rateDate, currency.locale)})
            </Text>
          </View>
          {data.foreign.approximate ? (
            <Muted>Approximate: no rate was available for the record&apos;s date, so the nearest saved rate was used.</Muted>
          ) : null}
          {data.foreign.edited ? <Muted>The amount was edited after conversion (e.g. to the amount actually charged).</Muted> : null}
        </>
      ) : null}
      {data.recurring ? (
        <Muted>Added automatically by a recurrence. Editing or deleting it here doesn&apos;t change the recurrence.</Muted>
      ) : null}
      {data.part === "extra" ? (
        <Muted>
          {data.type === "expense"
            ? "This is the part of a repayment that is more than what you borrowed, so it counts as an expense."
            : "This is the part of a collection that is more than what you lent, so it counts as income."}
        </Muted>
      ) : null}
      {data.linked ? (
        <Muted>
          This record belongs to a {OWNER_LABEL[data.linked.owner].toLowerCase()} and is edited or deleted there,
          so the two always stay in sync.
        </Muted>
      ) : null}
      <ErrorText message={remove.error} />
    </FloatingCard>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  title: { fontSize: font.title, fontWeight: "700", textAlign: "center" },
  amount: { fontSize: font.huge, fontWeight: "800" },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, minHeight: 32 },
});
