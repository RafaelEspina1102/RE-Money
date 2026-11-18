import type { CategoryKind } from "@/db/schema";
import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  createCategory,
  moveCategory,
  deleteOrArchiveCategory,
  getCategoriesList,
  getCategoryForm,
  getCategoryOptions,
  getParentOptions,
  restoreCategory,
  updateCategory,
} from "../services/categoryService";

export const useCategoriesList = () => useLiveData(getCategoriesList, []);
export const useCategoryOptions = (kind: CategoryKind) => useLiveData(() => getCategoryOptions(kind), [kind]);
export const useParentOptions = (kind: CategoryKind, excludeId?: number) =>
  useLiveData(() => getParentOptions(kind, excludeId), [kind, excludeId]);
export const useCategoryForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getCategoryForm(id)), [id]);

export const useCreateCategory = () => useMutation(createCategory);
export const useUpdateCategory = () => useMutation(updateCategory);
export const useDeleteOrArchiveCategory = () => useMutation(deleteOrArchiveCategory);
export const useRestoreCategory = () => useMutation(restoreCategory);
export const useMoveCategory = () => useMutation(moveCategory);
