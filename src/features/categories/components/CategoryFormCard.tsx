import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

import type { CategoryKind } from "@/db/schema";
import { CATEGORY_ICON_KEYS } from "@/shared/components/AppIcon";
import { Button, ErrorText, Muted, SegmentedControl, SwitchRow, TextField } from "@/shared/components/controls";
import { FloatingCard } from "@/shared/components/FloatingCard";
import { ColorPicker, IconPicker, SelectField } from "@/shared/components/Pickers";

import {
  useCreateCategory,
  useDeleteOrArchiveCategory,
  useParentOptions,
  useUpdateCategory,
} from "../hooks/useCategories";
import type { CategoryForm } from "../services/categoryService";
import { isDirty, useDiscardGuard } from "@/shared/hooks/useDiscardGuard";

/** Add/edit category card: Income|Expense, name, optional parent, icon (product spec §6). */
export function CategoryFormCard({ initial, defaultKind }: { initial: CategoryForm | null; defaultKind: CategoryKind }) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteOrArchiveCategory();
  const [kind, setKind] = useState<CategoryKind>(initial?.kind ?? defaultKind);
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "tag");
  const [color, setColor] = useState(initial?.color ?? (kind === "income" ? "#43A047" : "#E53935"));
  const [parentId, setParentId] = useState<number | null>(initial?.parentId ?? null);
  const [showInReports, setShowInReports] = useState(initial?.showInReports ?? true);
  const { data: parents } = useParentOptions(kind, initial?.id);
  const parentOptions = (parents ?? []).map((parent) => ({
    value: parent.id,
    label: parent.name,
    icon: parent.icon,
    color: parent.color,
  }));
  const validParent = parentId !== null && parentOptions.some((option) => option.value === parentId) ? parentId : null;

  const [initialSnapshot] = useState(() => ({ kind, name, icon, color, parentId, showInReports }));
  const { leave } = useDiscardGuard(isDirty({ kind, name, icon, color, parentId, showInReports }, initialSnapshot));
  const save = async () => {
    const input = { name, icon, color, parentId: validParent, showInReports };
    const result = initial ? await update.mutate(initial.id, input) : await create.mutate({ ...input, kind });
    if (result.ok) leave();
  };

  const confirmDelete = () => {
    if (!initial) return;
    const archive = initial.inUse || initial.hasChildren;
    Alert.alert(
      archive ? "Archive this category?" : "Delete this category?",
      archive
        ? "It is used by records, budgets or subcategories, so it will be archived: hidden from pickers but kept in history."
        : "This category is unused and will be removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: archive ? "Archive" : "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await remove.mutate(initial.id);
            if (result.ok) leave();
          },
        },
      ],
    );
  };

  return (
    <FloatingCard
      title={initial ? "Edit category" : "New category"}
      footer={
        <>
          {initial && !initial.archived ? (
            <Button
              label={initial.inUse || initial.hasChildren ? "Archive" : "Delete"}
              variant="danger"
              onPress={confirmDelete}
            />
          ) : null}
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
          <Button label="Save" onPress={save} loading={create.pending || update.pending} />
        </>
      }
    >
      <SegmentedControl
        options={[
          { value: "income", label: "Income" },
          { value: "expense", label: "Expense" },
        ]}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setParentId(null);
        }}
        disabled={initial !== null}
      />
      {initial ? <Muted>The type can&apos;t change after creation.</Muted> : null}
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Food" maxLength={60} autoFocus={!initial} />
      {initial?.hasChildren ? null : (
        <SelectField
          label="Parent category (optional)"
          value={validParent}
          options={parentOptions}
          onChange={setParentId}
          placeholder="None (top level)"
          allowClear="None (top level)"
          emptyMessage={`No ${kind} categories to nest under yet.`}
        />
      )}
      <IconPicker icons={CATEGORY_ICON_KEYS} value={icon} color={color} onChange={setIcon} />
      <ColorPicker value={color} onChange={setColor} />
      <SwitchRow
        label="Show in analysis"
        description="Turn off to hide this category from the Analysis charts. Balances and budgets still count it."
        value={showInReports}
        onChange={setShowInReports}
      />
      <ErrorText message={create.error ?? update.error ?? remove.error} />
    </FloatingCard>
  );
}
