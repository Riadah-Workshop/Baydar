import * as Location from 'expo-location';

export type PickResult = { ok: true; point: { lat: number; lon: number }; message: string } | { ok: false; message: string };

/**
 * Asks once for "while using the app" location and reads the current point.
 * Stored only on the user's own land or house (owner-only by database rules).
 */
export async function pickLocation(): Promise<PickResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return { ok: false, message: 'لم يُسمح بالموقع. يمكنك السماح من إعدادات الهاتف، أو المتابعة بطقس مركز المحافظة.' };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const lat = Math.round(pos.coords.latitude * 1e5) / 1e5, lon = Math.round(pos.coords.longitude * 1e5) / 1e5;
    return { ok: true, point: { lat, lon }, message: `حُدد الموقع بدقة نحو ${Math.round(pos.coords.accuracy ?? 50)} م.` };
  } catch {
    return { ok: false, message: 'تعذّر تحديد الموقع هنا. سنستخدم طقس مركز المحافظة.' };
  }
}
