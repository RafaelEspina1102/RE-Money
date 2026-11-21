import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { getPeriodSummary, getRecordDetail, getRecords, NO_FILTER, type RecordFilter } from "../services/recordsService";
import {
  createTransaction,
  deleteTransaction,
  getMovementFormValues,
  getTransactionFormValues,
  updateTransaction,
} from "../services/transactionService";

export const useRecords = (period: string, filter: RecordFilter = NO_FILTER) =>
  useLiveData(() => getRecords(period, filter), [period, filter]);
export const usePeriodSummary = (period: string, filter: RecordFilter = NO_FILTER) =>
  useLiveData(() => getPeriodSummary(period, filter), [period, filter]);
export const useRecordDetail = (id: number) => useLiveData(() => getRecordDetail(id), [id]);
export const useTransactionFormValues = (id: number | null) =>
  useLiveData(() => (id === null ? null : getTransactionFormValues(id)), [id]);

export const useCreateTransaction = () => useMutation(createTransaction);
export const useUpdateTransaction = () => useMutation(updateTransaction);
export const useDeleteTransaction = () => useMutation(deleteTransaction);
export const useMovementFormValues = (id: number | null) =>
  useLiveData(() => (id === null ? null : getMovementFormValues(id)), [id]);
