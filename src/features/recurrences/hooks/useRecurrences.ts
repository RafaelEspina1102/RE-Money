import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  createRecurrence,
  deleteRecurrence,
  getConversionPreview,
  getCurrencyChoices,
  getRecurrenceForm,
  getRecurrencesList,
  runRecurrences,
  updateRecurrence,
} from "../services/recurrenceService";

export const useRecurrencesList = () => useLiveData(getRecurrencesList, []);
export const useRecurrenceForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getRecurrenceForm(id)), [id]);

export const useCreateRecurrence = () => useMutation(createRecurrence);
export const useUpdateRecurrence = () => useMutation(updateRecurrence);
export const useDeleteRecurrence = () => useMutation(deleteRecurrence);
export const useCurrencyChoices = () => useLiveData(getCurrencyChoices, []);
export const useConversionPreview = (currencyCode: string | null, amountMinor: number | null) =>
  useLiveData(() => getConversionPreview(currencyCode, amountMinor), [currencyCode, amountMinor]);
/** Downloads needed rates, then creates due occurrences. */
export const useRunRecurrences = () => useMutation(runRecurrences);
