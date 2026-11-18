import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  createCredit,
  createCreditPurchase,
  deleteCreditPayment,
  deleteCreditWithHistory,
  getCreditDetail,
  getCreditForm,
  getCreditsList,
  recordCreditPayment,
  setCreditArchived,
  updateCredit,
  updateCreditPayment,
} from "../services/creditService";

export const useCreditsList = () => useLiveData(getCreditsList, []);
export const useCreditDetail = (id: number) => useLiveData(() => getCreditDetail(id), [id]);
export const useCreditForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getCreditForm(id)), [id]);

export const useCreateCredit = () => useMutation(createCredit);
export const useCreateCreditPurchase = () => useMutation(createCreditPurchase);
export const useUpdateCredit = () => useMutation(updateCredit);
export const useRecordCreditPayment = () => useMutation(recordCreditPayment);
export const useDeleteCreditPayment = () => useMutation(deleteCreditPayment);
export const useSetCreditArchived = () => useMutation(setCreditArchived);
export const useDeleteCreditWithHistory = () => useMutation(deleteCreditWithHistory);
export const useUpdateCreditPayment = () => useMutation(updateCreditPayment);
