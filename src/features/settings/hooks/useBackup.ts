import { useMutation } from "@/shared/hooks/useMutation";

import { exportDatabaseFile, exportJsonBackup, pickBackup, restoreBackup } from "../services/backupService";

export const useExportJsonBackup = () => useMutation(exportJsonBackup);
export const useExportDatabaseFile = () => useMutation(exportDatabaseFile);
export const usePickBackup = () => useMutation(pickBackup);
export const useRestoreBackup = () => useMutation(restoreBackup);
