import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { deleteTrashNow, emptyTrash, getLatestUndoable, getTrashList, restoreFromTrash } from "../services/trashService";

export const useTrashList = () => useLiveData(() => getTrashList(), []);
export const useLatestUndoable = () => useLiveData(() => getLatestUndoable(), []);
export const useRestoreFromTrash = () => useMutation(restoreFromTrash);
export const useDeleteTrashNow = () => useMutation(deleteTrashNow);
export const useEmptyTrash = () => useMutation(emptyTrash);
