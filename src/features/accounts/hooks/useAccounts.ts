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
import { getNetWorth } from "../services/netWorthService";

export const useAccountsList = () => useLiveData(getAccountsList, []);
/** `kind: "cash"` leaves out credit accounts (debts, savings, payments, income). */
export const useAccountOptions = (kind?: "cash" | "credit") => useLiveData(() => getAccountOptions(kind), [kind]);
/** Net worth as of today with its parts (Accounts tab card). */
export const useNetWorth = () => useLiveData(getNetWorth, []);
export const useAccountForm = (id: number | null) =>
  useLiveData(() => (id === null ? null : getAccountForm(id)), [id]);
export const useAllTimeSummary = (accountIds: number[] = []) =>
  useLiveData(() => getAllTimeSummary(accountIds), [accountIds]);

export const useCreateAccount = () => useMutation(createAccount);
export const useUpdateAccount = () => useMutation(updateAccount);
export const useDeleteOrArchiveAccount = () => useMutation(deleteOrArchiveAccount);
export const useRestoreAccount = () => useMutation(restoreAccount);
export const useMoveAccount = () => useMutation(moveAccount);
