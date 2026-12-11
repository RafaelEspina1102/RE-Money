import { useLiveData } from "@/shared/hooks/useLiveData";
import { useMutation } from "@/shared/hooks/useMutation";

import { exportDatabaseFile, exportJsonBackup, getBackupStatus, pickBackup, restoreBackup } from "../services/backupService";

export const useBackupStatus = () => useLiveData(() => getBackupStatus(), []);

export const useExportJsonBackup = () => useMutation(exportJsonBackup);
export const useExportDatabaseFile = () => useMutation(exportDatabaseFile);
export const usePickBackup = () => useMutation(pickBackup);
export const useRestoreBackup = () => useMutation(restoreBackup);
