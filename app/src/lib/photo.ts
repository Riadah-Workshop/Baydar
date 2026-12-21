import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export type Photo = { uri: string; base64: string; width: number; height: number };
const MAX = 1280; // enough detail for the model to see spots and pests, and a small file on a weak signal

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
  // Size from the decoded image itself (the picker's width/height can be missing for some photos).
  const original = await ImageManipulator.manipulate(a.uri).renderAsync();
  const w = original.width, h = original.height;
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(w, h) > MAX) ctx.resize(w >= h ? { width: MAX, height: null } : { width: null, height: MAX });
  const ref = await ctx.renderAsync();
  let img = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  // keep the upload small on a weak signal: about 500 KB at most
  if ((img.base64?.length ?? 0) > 700_000) img = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.5, base64: true });
  const base64 = (img.base64 ?? '').replace(/^data:image\/\w+;base64,/, '');
  return { uri: img.uri, base64, width: img.width, height: img.height };
}
