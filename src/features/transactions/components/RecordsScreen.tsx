import { router, useFocusEffect } from "expo-router";
import { Check, Repeat } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Alert, BackHandler, Platform, Pressable, SectionList, StyleSheet, Text, ToastAndroid, View } from "react-native";

import { usePeriod } from "@/providers/PeriodProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, ErrorText } from "@/shared/components/controls";
import { MoneyText } from "@/shared/components/MoneyText";
import { formatLocalDate } from "@/shared/lib/dates";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { useBulkDelete, useBulkUpdate, useRecords, useRecordSearch } from "../hooks/useTransactions";
import { isFiltered, NO_FILTER, type RecordFilter, type RecordRow } from "../services/recordsService";
import { type BulkChange, SHARED_BULK_ACCOUNT } from "../services/transactionService";
import { BulkEditSheet, type BulkEditAction } from "./BulkEditSheet";
import { PeriodSummaryHeader, SearchSummaryHeader } from "./PeriodSummaryHeader";
import { RecordFilterBar } from "./RecordFilterBar";
import { RecordSearchField } from "./RecordSearchField";
import { type BulkAction, RecordSelectionBar } from "./RecordSelectionBar";

const NONE: ReadonlySet<number> = new Set();

const LINKED_NOTES = {
  debt: "This record belongs to a debt. Change it from Debts.",
  credit: "This record belongs to a credit. Change it from Debts → Credit.",
  savings: "This record belongs to a savings goal. Change it from Savings.",
} as const;

/** A short note at the bottom of the screen (Android toast). */
function showNote(message: string) {
  if (Platform.OS === "android") ToastAndroid.show(message, ToastAndroid.SHORT);
  else Alert.alert(message);
}

const recordsLabel = (count: number) => (count === 1 ? "1 record" : `${count} records`);

export function RecordRowView({
  row,
  selecting = false,
  selected = false,
  onSelect,
}: {
  row: RecordRow;
  /** Selection mode: a tap selects instead of opening the record. */
  selecting?: boolean;
  selected?: boolean;
  /** Long-press (or a tap while selecting). Omit to turn selection off. */
  onSelect?: (row: RecordRow) => void;
}) {
  const { colors } = useAppTheme();
  const tone = row.tone === "neutral" ? "neutral" : row.tone;
  const open = () => router.push({ pathname: "/record", params: { id: String(row.id), part: row.part } });
  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : "button"}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityHint={selecting ? undefined : onSelect ? "Opens the record. Long-press to select" : "Opens the record"}
      onPress={selecting ? () => onSelect?.(row) : open}
      onLongPress={onSelect ? () => onSelect(row) : undefined}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? `${colors.primary}26` : pressed ? colors.surfaceAlt : colors.surface,
        },
      ]}
    >
      {selected ? (
        <View style={[styles.check, { backgroundColor: colors.primary }]}>
          <Check size={20} color={colors.onPrimary} />
        </View>
      ) : (
        <IconBadge name={row.icon} color={row.color} />
      )}
      <View style={styles.rowText}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.text, flexShrink: 1 }]}>
            {row.title}
          </Text>
          {row.recurring ? <Repeat size={13} color={colors.textMuted} accessibilityLabel="Recurring" /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.subtitle, { color: colors.textMuted }]}>
          {row.subtitle}
          {row.foreign ? ` · ${row.foreign.label} @ ${row.foreign.rateLabel}` : ""}
          {row.note ? ` · ${row.note}` : ""}
        </Text>
      </View>
      <View style={styles.amount}>
        {tone === "neutral" ? (
          <MoneyText minor={row.signedMinor === 0 ? row.amountMinor : row.signedMinor} tone="neutral" sign={row.signedMinor === 0 ? "auto" : "always"} style={styles.money} />
        ) : (
          <MoneyText minor={row.amountMinor} tone={tone} style={styles.money} />
        )}
        {row.isFuture ? <Text style={[styles.future, { color: colors.warning }]}>Scheduled</Text> : null}
      </View>
    </Pressable>
  );
}

/**
 * Records tab body: header (month or search results), filter/search row or the
 * selection bar, and the list. Long-press starts selecting records for a bulk
 * delete or a change of category, account or date.
 */
export function RecordsScreen({ hasAccounts }: { hasAccounts: boolean }) {
  const { period } = usePeriod();
  const { currency } = useSettings();
  const { colors } = useAppTheme();
  // Kept while the app is open (also across months); not saved.
  const [filter, setFilter] = useState<RecordFilter>(NO_FILTER);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searching = searchOpen && query !== "";
  const { data: monthGroups } = useRecords(period, filter);
  const { data: found } = useRecordSearch(searching ? query : "", filter);
  const groups = (searching ? found?.groups : monthGroups) ?? [];
  const rows = groups.flatMap((group) => group.rows);

  // The selection belongs to what's listed: another month, filter or search starts empty.
  const viewKey = JSON.stringify([searching ? `search:${query}` : `month:${period}`, filter]);
  const [selection, setSelection] = useState<{ key: string; ids: ReadonlySet<number> }>({ key: "", ids: NONE });
  // Linked records (debt, credit, savings) are changed from their owner, never in bulk.
  const selectable = rows.filter((row) => row.linked === null);
  const selectedRows = selection.key === viewKey ? selectable.filter((row) => selection.ids.has(row.id)) : [];
  const selectedIds: ReadonlySet<number> = new Set(selectedRows.map((row) => row.id));
  const selecting = selectedIds.size > 0;
  const clearSelection = () => setSelection({ key: "", ids: NONE });

  const bulkDelete = useBulkDelete();
  const bulkUpdate = useBulkUpdate();
  const [editing, setEditing] = useState<BulkEditAction | null>(null);
  const busy = bulkDelete.pending || bulkUpdate.pending;

  // Android Back leaves selection mode first, then the search.
  useFocusEffect(
    useCallback(() => {
      if (!selecting && !searchOpen) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (selecting) {
          setSelection({ key: "", ids: NONE });
        } else {
          setSearchOpen(false);
          setQuery("");
        }
        return true;
      });
      return () => subscription.remove();
    }, [selecting, searchOpen]),
  );

  const select = (row: RecordRow) => {
    if (row.linked) {
      showNote(LINKED_NOTES[row.linked.owner]);
      return;
    }
    const next = new Set(selectedIds);
    if (next.has(row.id)) next.delete(row.id);
    else next.add(row.id);
    bulkDelete.setError(null);
    setSelection({ key: viewKey, ids: next });
  };

  const types = new Set(selectedRows.map((row) => row.type));
  const blocked: Partial<Record<BulkAction, string>> = {
    category:
      types.has("transfer") || (types.has("income") && types.has("expense"))
        ? "Choose only expenses or only incomes to change their category."
        : undefined,
    account: types.has("transfer")
      ? "Transfers have two accounts; change them one at a time."
      : selectedRows.some((row) => row.parts !== null)
        ? SHARED_BULK_ACCOUNT
        : undefined,
  };

  const confirmDelete = () => {
    const ids = [...selectedIds];
    Alert.alert(
      `Delete ${recordsLabel(ids.length)}?`,
      "Their amounts leave the account balances, analysis and budgets. Undo or Recently deleted brings them back for 2 days.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await bulkDelete.mutate(ids);
            if (result.ok) clearSelection();
          },
        },
      ],
    );
  };

  const onAction = (action: BulkAction) => {
    const reason = blocked[action];
    if (reason) {
      showNote(reason);
      return;
    }
    if (action === "delete") {
      confirmDelete();
      return;
    }
    bulkUpdate.setError(null);
    setEditing(action);
  };

  const applyEdit = (change: BulkChange, label: string) => {
    const ids = [...selectedIds];
    Alert.alert(`Change ${recordsLabel(ids.length)} to ${label}?`, "There's no Undo for changes; you can change them again later.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Change",
        onPress: async () => {
          const result = await bulkUpdate.mutate(ids, change);
          if (!result.ok) return;
          setEditing(null);
          clearSelection();
          showNote(`${recordsLabel(result.value)} changed.`);
        },
      },
    ]);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  const controls = hasAccounts ? (
    <>
      {searchOpen ? <RecordSearchField initialQuery={query} onQuery={setQuery} onClose={closeSearch} /> : null}
      {selecting ? (
        <>
          <RecordSelectionBar
            count={selectedIds.size}
            canSelectMore={selectable.some((row) => !selectedIds.has(row.id))}
            blocked={blocked}
            busy={busy}
            onAction={onAction}
            onSelectAll={() => setSelection({ key: viewKey, ids: new Set(selectable.map((row) => row.id)) })}
            onClose={clearSelection}
          />
          {bulkDelete.error ? (
            <View style={styles.error}>
              <ErrorText message={bulkDelete.error} />
            </View>
          ) : null}
        </>
      ) : (
        <RecordFilterBar value={filter} onChange={setFilter} onSearch={searchOpen ? undefined : () => setSearchOpen(true)} />
      )}
    </>
  ) : null;

  const sections = groups.map((group) => ({ key: group.localDate, group, data: group.rows }));

  return (
    <>
      {searching ? (
        <SearchSummaryHeader result={found}>{controls}</SearchSummaryHeader>
      ) : (
        <PeriodSummaryHeader filter={filter}>{controls}</PeriodSummaryHeader>
      )}
      <SectionList
        sections={sections}
        extraData={selectedIds}
        keyExtractor={(row) => `${row.id}-${row.part}`}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderSectionHeader={({ section }) => (
          <View style={[styles.sectionHeader, { backgroundColor: colors.background }]}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
              {formatLocalDate(section.group.localDate, currency.locale)}
            </Text>
            {section.group.netMinor !== 0 ? (
              <MoneyText minor={section.group.netMinor} tone="auto" sign="always" style={styles.sectionNet} />
            ) : null}
          </View>
        )}
        renderItem={({ item }) => (
          <RecordRowView
            row={item}
            selecting={selecting}
            selected={item.linked === null && selectedIds.has(item.id)}
            onSelect={busy ? undefined : select}
          />
        )}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
        ListEmptyComponent={
          searching ? (
            !found ? undefined : (
              <EmptyState
                title="No records found"
                message={
                  isFiltered(filter)
                    ? `Nothing matches “${query}” with this filter. Try other words or clear the filter.`
                    : `Nothing in any month matches “${query}”. Search looks at notes, categories, accounts, debts, credits, savings goals, dates and amounts.`
                }
              />
            )
          ) : hasAccounts ? (
            isFiltered(filter) ? (
              <EmptyState title="No matching records" message="Nothing this month matches the filter. Change or clear it above." />
            ) : (
              <EmptyState title="No records this month" message="Tap + to add an income, expense or transfer." />
            )
          ) : (
            <EmptyState
              title="Welcome to RE-Money"
              message="Add your first account and category to start recording."
              action={
                <View style={{ gap: spacing.sm, alignSelf: "stretch" }}>
                  <Button label="Add an account" onPress={() => router.push("/account")} />
                  {/* MoneyWallet asks on first start: new here, or restore a previous backup? */}
                  <Button label="Restore a backup" variant="secondary" onPress={() => router.push("/settings")} />
                </View>
              }
            />
          )
        }
      />
      {editing ? (
        <BulkEditSheet
          action={editing}
          count={selectedIds.size}
          categoryKind={types.has("income") ? "income" : "expense"}
          onlyCash={types.has("income")}
          busy={bulkUpdate.pending}
          error={bulkUpdate.error}
          onApply={applyEdit}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  sectionTitle: { fontSize: font.small, fontWeight: "700" },
  sectionNet: { fontSize: font.small, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 64, paddingVertical: spacing.sm },
  rowText: { flex: 1, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: font.body, fontWeight: "600" },
  subtitle: { fontSize: font.small },
  amount: { alignItems: "flex-end" },
  money: { fontSize: font.body, fontWeight: "700" },
  future: { fontSize: 11, fontWeight: "700" },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 72 },
  check: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  error: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
