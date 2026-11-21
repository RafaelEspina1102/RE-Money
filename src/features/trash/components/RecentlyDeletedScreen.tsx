import { Trash2 } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSettings } from "@/providers/SettingsProvider";
import { Button, EmptyState, ErrorText, Muted, SegmentedControl } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatDateTime } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useDeleteTrashNow, useEmptyTrash, useRestoreFromTrash, useTrashList } from "../hooks/useTrash";
import type { TrashItem } from "../services/trashService";

function timeLeft(expiresAt: number): string {
  const hours = Math.max(0, Math.ceil((expiresAt - Date.now()) / 3_600_000));
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  return `${hours}h`;
}

function Row({ item }: { item: TrashItem }) {
  const { colors } = useAppTheme();
  const { currency } = useSettings();
  const restore = useRestoreFromTrash();
  const remove = useDeleteTrashNow();
  return (
    <View style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: font.body, fontWeight: "700" }}>{item.title}</Text>
          {item.subtitle ? <Muted>{item.subtitle}</Muted> : null}
          <Muted>
            Deleted {formatDateTime(item.createdAt, currency.locale)} · gone for good in {timeLeft(item.expiresAt)}
          </Muted>
        </View>
        {item.amountMinor !== null ? <MoneyText minor={item.amountMinor} style={styles.amount} /> : null}
      </View>
      <View style={styles.actions}>
        <Button
          label="Delete now"
          variant="ghost"
          onPress={() =>
            Alert.alert("Delete permanently?", `"${item.title}" can't be restored after this.`, [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => void remove.mutate(item.id) },
            ])
          }
        />
        <Button label="Restore" variant="secondary" loading={restore.pending} onPress={() => void restore.mutate(item.id)} />
      </View>
      <ErrorText message={restore.error ?? remove.error} />
    </View>
  );
}

export type BinTab = "deleted" | "archived";

/**
 * Sidebar → Recently deleted. Two tabs: everything deleted in the last 2 days, and
 * Archived (`archivedSection`, composed by the route from the features that archive).
 * Archived items can only be restored, never deleted for good.
 */
export function RecentlyDeletedScreen({ archivedSection, initialTab = "deleted" }: { archivedSection?: ReactNode; initialTab?: BinTab }) {
  const [tab, setTab] = useState<BinTab>(initialTab);
  // Opening the screen again with ?tab=archived (Accounts → Archived accounts) switches tab.
  const [requested, setRequested] = useState(initialTab);
  if (requested !== initialTab) {
    setRequested(initialTab);
    setTab(initialTab);
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.tabs}>
        <SegmentedControl<BinTab>
          options={[
            { value: "deleted", label: "Recently deleted" },
            { value: "archived", label: "Archived" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "deleted" ? <DeletedList /> : <ArchivedTab>{archivedSection}</ArchivedTab>}
    </View>
  );
}

function ArchivedTab({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.intro}>
        <Muted>
          Archived accounts aren&apos;t offered when adding records and aren&apos;t part of Total balance. Records that
          only use them are hidden from Records, Analysis and Budget, but debts, credits and savings still count their
          payments.
        </Muted>
        <Muted>
          Archived categories aren&apos;t offered when adding records or budgets. Their past records still show and
          count.
        </Muted>
        <Muted>Archived items can&apos;t be deleted, so your records stay consistent. Restore brings one back.</Muted>
      </View>
      {children}
    </ScrollView>
  );
}

function DeletedList() {
  const { colors } = useAppTheme();
  const { data } = useTrashList();
  const empty = useEmptyTrash();
  const items = data ?? [];
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.intro}>
        <Muted>
          Deleted items stay here for 2 days, then are removed for good. Restoring puts an item back exactly as it was,
          including its effect on balances and budgets.
        </Muted>
        {items.length > 0 ? (
          <Button
            label="Empty bin"
            variant="danger"
            icon={<Trash2 size={16} color="#FFFFFF" />}
            loading={empty.pending}
            onPress={() =>
              Alert.alert("Empty the bin?", `${items.length} item(s) will be deleted permanently.`, [
                { text: "Cancel", style: "cancel" },
                { text: "Empty bin", style: "destructive", onPress: () => void empty.mutate() },
              ])
            }
          />
        ) : null}
        <ErrorText message={empty.error} />
      </View>
      {items.length === 0 ? (
        <EmptyState title="Nothing deleted recently" message="Deleted records, accounts, categories and more appear here for 2 days." />
      ) : (
        items.map((item) => <Row key={item.id} item={item} />)
      )}
      <View style={{ height: spacing.xxl, backgroundColor: colors.background }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  intro: { padding: spacing.lg, gap: spacing.md },
  row: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  top: { flexDirection: "row", gap: spacing.md },
  amount: { fontSize: font.body, fontWeight: "700" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
});
