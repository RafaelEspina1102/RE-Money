import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  getPeriodSummary,
  getRecordDetail,
  getRecords,
  NO_FILTER,
  type RecordFilter,
  type RecordPart,
  searchRecords,
} from "../services/recordsService";
import {
  bulkDeleteTransactions,
  bulkUpdateTransactions,
  createTransaction,
  deleteTransaction,
  getMovementFormValues,
  getTransactionFormValues,
  updateTransaction,
} from "../services/transactionService";
import { exportRecordsCsv } from "../services/csvExportService";

export const useRecords = (period: string, filter: RecordFilter = NO_FILTER) =>
  useLiveData(() => getRecords(period, filter), [period, filter]);
/** Records from any month matching `query` (empty query: no results). */
export const useRecordSearch = (query: string, filter: RecordFilter = NO_FILTER) =>
  useLiveData(() => searchRecords(query, filter), [query, filter]);
export const usePeriodSummary = (period: string, filter: RecordFilter = NO_FILTER) =>
  useLiveData(() => getPeriodSummary(period, filter), [period, filter]);
export const useRecordDetail = (id: number, part: RecordPart = "main") =>
  useLiveData(() => getRecordDetail(id, part), [id, part]);
export const useTransactionFormValues = (id: number | null) =>
  useLiveData(() => (id === null ? null : getTransactionFormValues(id)), [id]);

export const useCreateTransaction = () => useMutation(createTransaction);
export const useUpdateTransaction = () => useMutation(updateTransaction);
export const useDeleteTransaction = () => useMutation(deleteTransaction);
export const useBulkDelete = () => useMutation(bulkDeleteTransactions);
export const useBulkUpdate = () => useMutation(bulkUpdateTransactions);
export const useMovementFormValues = (id: number | null) =>
  useLiveData(() => (id === null ? null : getMovementFormValues(id)), [id]);
export const useExportRecordsCsv = () => useMutation(exportRecordsCsv);
