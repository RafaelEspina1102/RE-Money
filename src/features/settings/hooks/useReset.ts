import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { getResetPreview, resetData } from "../services/resetService";

export const useResetPreview = () => useLiveData(getResetPreview, []);
export const useResetData = () => useMutation(resetData);
