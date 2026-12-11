import { useLiveData } from "@/shared/hooks/useLiveData";

import { getUpcoming } from "../services/upcomingService";

export const useUpcoming = (days: number) => useLiveData(() => getUpcoming(days), [days]);
