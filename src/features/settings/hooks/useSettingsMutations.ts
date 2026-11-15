import { useMutation } from "@/shared/hooks/useMutation";

import { updateSettings } from "../services/settingsService";

export const useUpdateSettings = () => useMutation(updateSettings);
