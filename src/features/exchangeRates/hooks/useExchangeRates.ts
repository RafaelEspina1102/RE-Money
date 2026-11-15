import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { getForeignCurrenciesInUse, runRecurrences } from "../../recurrences/services/recurrenceService";
import { getExchangeRateStatus, saveManualRate, setOnlineRates } from "../services/exchangeRateService";

export const useExchangeRateStatus = () => useLiveData(() => getExchangeRateStatus(getForeignCurrenciesInUse()), []);
export const useSetOnlineRates = () => useMutation(setOnlineRates);
export const useSaveManualRate = () => useMutation(saveManualRate);
/** Forces today's download, then creates any held occurrences. */
export const useUpdateRatesNow = () => useMutation(() => runRecurrences({ forceDailyRates: true }));
