import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { getAllTimeSummary } from "../../transactions/services/recordsService";
import {
  createAccount,
  moveAccount,
  deleteOrArchiveAccount,
  getAccountForm,
  getAccountOptions,
  getAccountsList,
  restoreAccount,
  updateAccount,
} from "../services/accountService";

export const useAccountsList = () => useLiveData(getAccountsList, []);
export const useAccountOptions = () => useLiveData(getAccountOptions, []);
export const useAccountForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getAccountForm(id)), [id]);
export const useAllTimeSummary = () => useLiveData(getAllTimeSummary, []);

export const useCreateAccount = () => useMutation(createAccount);
export const useUpdateAccount = () => useMutation(updateAccount);
export const useDeleteOrArchiveAccount = () => useMutation(deleteOrArchiveAccount);
export const useRestoreAccount = () => useMutation(restoreAccount);
export const useMoveAccount = () => useMutation(moveAccount);
