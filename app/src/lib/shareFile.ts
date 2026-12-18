import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Phones: writes the text to a file and opens the share sheet (Google Earth, WhatsApp, Files…). */
export async function shareTextFile(name: string, text: string, mimeType: string, uti?: string): Promise<boolean> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: name });
  return true;
}
