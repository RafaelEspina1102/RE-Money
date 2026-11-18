import { router } from "expo-router";
import { EyeOff, Plus } from "lucide-react-native";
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
  const restore = useRestoreCategory();
  const move = useMoveCategory();
  const [showArchived, setShowArchived] = useState(false);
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
      {archived.length > 0 ? (
        <>
          <SectionHeader
            title={`Archived (${archived.length})`}
            right={<Button label={showArchived ? "Hide" : "Show"} variant="ghost" onPress={() => setShowArchived(!showArchived)} />}
          />
          {showArchived
            ? archived.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  right={<Button label="Restore" variant="secondary" onPress={() => void restore.mutate(category.id)} />}
                />
              ))
            : null}
          <View style={styles.pad}>
            <ErrorText message={restore.error} />
          </View>
        </>
      ) : null}
      <View style={styles.pad}>
        <Button label="Add new category" icon={<Plus size={18} color="#FFFFFF" />} onPress={() => router.push("/category")} />
      </View>
    </ScrollView>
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
