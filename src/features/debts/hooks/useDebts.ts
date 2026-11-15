import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  createDebt,
  deleteDebtPayment,
  deleteDebtWithHistory,
  getDebtDetail,
  getDebtForm,
  getDebtsList,
  recordDebtPayment,
  setDebtArchived,
  updateDebt,
  updateDebtPayment,
} from "../services/debtService";

export const useDebtsList = () => useLiveData(getDebtsList, []);
export const useDebtDetail = (id: number) => useLiveData(() => getDebtDetail(id), [id]);
export const useDebtForm = (id: number | null) => useLiveData(() => (id === null ? null : getDebtForm(id)), [id]);

export const useCreateDebt = () => useMutation(createDebt);
export const useUpdateDebt = () => useMutation(updateDebt);
export const useRecordDebtPayment = () => useMutation(recordDebtPayment);
export const useDeleteDebtPayment = () => useMutation(deleteDebtPayment);
export const useSetDebtArchived = () => useMutation(setDebtArchived);
export const useDeleteDebtWithHistory = () => useMutation(deleteDebtWithHistory);
export const useUpdateDebtPayment = () => useMutation(updateDebtPayment);
