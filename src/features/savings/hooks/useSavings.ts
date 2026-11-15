import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import {
  createSavingsGoal,
  deleteSavingsGoalWithHistory,
  deleteSavingsMovement,
  getSavingsDetail,
  getSavingsGoalForm,
  getSavingsList,
  recordSavingsDeposit,
  recordSavingsWithdrawal,
  reopenSavingsGoal,
  updateSavingsGoal,
  updateSavingsMovement,
  withdrawEverything,
} from "../services/savingsService";

export const useSavingsList = () => useLiveData(getSavingsList, []);
export const useSavingsDetail = (id: number) => useLiveData(() => getSavingsDetail(id), [id]);
export const useSavingsGoalForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getSavingsGoalForm(id)), [id]);

export const useCreateSavingsGoal = () => useMutation(createSavingsGoal);
export const useUpdateSavingsGoal = () => useMutation(updateSavingsGoal);
export const useRecordSavingsDeposit = () => useMutation(recordSavingsDeposit);
export const useRecordSavingsWithdrawal = () => useMutation(recordSavingsWithdrawal);
export const useWithdrawEverything = () => useMutation(withdrawEverything);
export const useReopenSavingsGoal = () => useMutation(reopenSavingsGoal);
export const useDeleteSavingsMovement = () => useMutation(deleteSavingsMovement);
export const useDeleteSavingsGoalWithHistory = () => useMutation(deleteSavingsGoalWithHistory);
export const useUpdateSavingsMovement = () => useMutation(updateSavingsMovement);
