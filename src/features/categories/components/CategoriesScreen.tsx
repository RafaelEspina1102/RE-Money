import { router } from "expo-router";
import { Archive, EyeOff, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { IconBadge } from "@/shared/components/AppIcon";
import { Button, EmptyState, ErrorText, Muted, SectionHeader } from "@/shared/components/controls";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { MoveButtons } from "@/shared/components/MoveButtons";

import { useCategoriesList, useMoveCategory, useRestoreCategory } from "../hooks/useCategories";
import type { CategoryView } from "../services/categoryService";

function CategoryRow({
  category,
  child,
  right,
  arranging,
}: {
  category: CategoryView;
  child?: boolean;
  right?: React.ReactNode;
  arranging?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Edit this category"
      onPress={() => router.push({ pathname: "/category", params: { id: String(category.id) } })}
      disabled={arranging}
      style={({ pressed }) => [
        styles.row,
        child && styles.child,
        { backgroundColor: pressed ? colors.surfaceAlt : colors.surface },
      ]}
    >
      <IconBadge name={category.icon} color={category.color} size={child ? 32 : 40} />
      <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
        {category.name}
      </Text>
      {!category.showInReports ? (
        <EyeOff size={16} color={colors.textMuted} accessibilityLabel="Hidden from analysis" />
      ) : null}
      {right}
    </Pressable>
  );
}

function CategoryTree({
  nodes,
  arranging,
  onMove,
}: {
  nodes: CategoryView[];
  arranging: boolean;
  onMove: (id: number, direction: "up" | "down") => void;
}) {
  const arrows = (category: CategoryView, index: number, count: number) =>
    arranging ? (
      <MoveButtons
        label={category.name}
        canMoveUp={index > 0}
        canMoveDown={index < count - 1}
        onMove={(direction) => onMove(category.id, direction)}
      />
    ) : undefined;
  return (
    <>
      {nodes.map((node, index) => (
        <View key={node.id}>
          <CategoryRow category={node} arranging={arranging} right={arrows(node, index, nodes.length)} />
          {node.children.map((child, childIndex) => (
            <CategoryRow
              key={child.id}
              category={child}
              child
              arranging={arranging}
              right={arrows(child, childIndex, node.children.length)}
            />
          ))}
        </View>
      ))}
    </>
  );
}

export function CategoriesScreen() {
  const { data } = useCategoriesList();
  const { colors } = useAppTheme();
  const move = useMoveCategory();
  const [arranging, setArranging] = useState(false);
  const onMove = (id: number, direction: "up" | "down") => void move.mutate(id, direction);
  const canArrange = (data?.income.length ?? 0) + (data?.expense.length ?? 0) > 1;
  const archived = data?.archived ?? [];
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <SectionHeader
        title="Income categories"
        right={
          canArrange ? (
            <Button label={arranging ? "Done" : "Arrange"} variant="ghost" onPress={() => setArranging(!arranging)} />
          ) : null
        }
      />
      {arranging ? (
        <Muted style={styles.hint}>
          Use ↑ ↓ to change the order. Subcategories move within their parent. Pickers and Budget use the same order.
        </Muted>
      ) : null}
      {data?.income.length ? (
        <CategoryTree nodes={data.income} arranging={arranging} onMove={onMove} />
      ) : (
        <EmptyState title="No income categories" message="For example Salary, Business or Gifts." />
      )}
      <SectionHeader title="Expense categories" />
      {data?.expense.length ? (
        <CategoryTree nodes={data.expense} arranging={arranging} onMove={onMove} />
      ) : (
        <EmptyState title="No expense categories" message="For example Food, Transport or Bills." />
      )}
      <View style={styles.pad}>
        <Button label="Add new category" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/category")} />
      </View>
      {archived.length > 0 ? (
        <View style={styles.pad}>
          <Button
            label={`Archived categories (${archived.length})`}
            variant="ghost"
            icon={<Archive size={18} color={colors.primary} />}
            onPress={() => router.push({ pathname: "/recently-deleted", params: { tab: "archived" } })}
          />
          <Muted style={{ textAlign: "center" }}>Archived categories are in Recently deleted → Archived.</Muted>
        </View>
      ) : null}
    </ScrollView>
  );
}

/**
 * Recently deleted → Archived: archived categories with Restore only. They can't
 * be deleted from here (owner decision 2026-11-21): records and budgets still use them.
 */
export function ArchivedCategoriesList() {
  const { data } = useCategoriesList();
  const { colors } = useAppTheme();
  const restore = useRestoreCategory();
  const archived = data?.archived ?? [];
  return (
    <>
      <SectionHeader title={`Categories (${archived.length})`} />
      {archived.length === 0 ? (
        <Muted style={styles.hint}>No archived categories.</Muted>
      ) : (
        archived.map((category) => (
          <View key={category.id} style={[styles.row, { backgroundColor: colors.surface }]}>
            <IconBadge name={category.icon} color={category.color} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                {category.name}
              </Text>
              <Muted>{category.kind === "income" ? "Income" : "Expense"} category</Muted>
            </View>
            <Button
              label="Restore"
              variant="secondary"
              disabled={restore.pending}
              onPress={() => void restore.mutate(category.id)}
            />
          </View>
        ))
      )}
      <View style={styles.pad}>
        <ErrorText message={restore.error} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 140 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 56 },
  child: { paddingLeft: spacing.xxl + spacing.lg, minHeight: 48 },
  name: { flex: 1, fontSize: font.body, fontWeight: "600" },
  pad: { padding: spacing.lg },
  hint: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
