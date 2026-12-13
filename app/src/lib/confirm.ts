import { Alert, Platform } from 'react-native';

export function confirmAsync(title: string, message: string, okLabel = 'نعم'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'إلغاء', style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') { globalThis.alert?.(message ? `${title}\n\n${message}` : title); return; }
  Alert.alert(title, message);
}
