import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { AppError } from "./errors";

/**
 * Writes a file to the app cache and opens the Android share sheet, so the user can
 * save it to Files/Drive/etc. Nothing is uploaded by the app.
 */
export async function writeAndShare(
  name: string,
  content: string | Uint8Array,
  mimeType: string,
  dialogTitle: string,
): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  if (!(await Sharing.isAvailableAsync())) {
    throw new AppError("STORAGE", "Sharing isn't available on this device, so the file can't be saved.");
  }
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}
