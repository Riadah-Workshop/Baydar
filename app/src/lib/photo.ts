import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type Photo = { uri: string; base64: string; width: number; height: number };
const MAX = 1568; // the vision model reads at most this many pixels on the long side

/** Take or choose a photo and shrink it to a small JPEG (fast to send on a weak signal). Null if cancelled. */
export async function getPhoto(from: 'camera' | 'library'): Promise<Photo | null> {
  if (from === 'camera' && Platform.OS !== 'web') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error('camera');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const r = from === 'camera' && Platform.OS !== 'web' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const ctx = ImageManipulator.manipulate(a.uri);
  const long = Math.max(a.width || 0, a.height || 0);
  if (long > MAX) ctx.resize(a.width >= a.height ? { width: MAX, height: null } : { width: null, height: MAX });
  const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  const base64 = (img.base64 ?? '').replace(/^data:image\/\w+;base64,/, '');
  return { uri: img.uri, base64, width: img.width, height: img.height };
}
