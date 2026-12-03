import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { completeTutorial, getDoneTopics, isTutorialPending, markTopicDone, restartTutorial } from "../services/tutorialService";

/** True while the first-run tutorial still has to be shown. */
export const useTutorialPending = () => useLiveData(isTutorialPending, []).data ?? false;
export const useDoneTopics = () => useLiveData(getDoneTopics, []);

export const useCompleteTutorial = () => useMutation(completeTutorial);
export const useMarkTopicDone = () => useMutation(markTopicDone);
export const useRestartTutorial = () => useMutation(restartTutorial);
