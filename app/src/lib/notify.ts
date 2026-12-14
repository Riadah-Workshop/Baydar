import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { DEFAULT_SETTINGS, type CustomReminder, type Reminder, type ReminderSettings } from './reminders';

const SETTINGS_KEY = 'baydar-reminder-settings-v1';
const CUSTOM_KEY = 'baydar-custom-reminders-v1';
const PREFIX = 'baydar-';
const MAX_SCHEDULED = 60; // iOS keeps at most 64 pending notifications per app
export const canNotify = Platform.OS === 'ios' || Platform.OS === 'android';

if (canNotify) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

const read = async <T,>(key: string, fallback: T): Promise<T> => {
  try { const raw = await AsyncStorage.getItem(key); return raw ? { ...fallback, ...JSON.parse(raw) } : fallback; } catch { return fallback; }
};
export const loadSettings = () => read<ReminderSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
export const saveSettings = async (s: ReminderSettings) => { try { await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* memory only */ } };
export const loadCustom = async (): Promise<CustomReminder[]> => {
  try { const raw = await AsyncStorage.getItem(CUSTOM_KEY); return raw ? (JSON.parse(raw) as CustomReminder[]) : []; } catch { return []; }
};
export const saveCustom = async (list: CustomReminder[]) => { try { await AsyncStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch { /* memory only */ } };

export type Permission = 'granted' | 'denied' | 'undetermined' | 'unsupported';
export async function permission(): Promise<Permission> {
  if (!canNotify) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}
export async function askPermission(): Promise<Permission> {
  if (!canNotify) return 'unsupported';
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace -- exported from NotificationChannelManager.types; the lint resolver misses it
    const { HIGH, MAX } = Notifications.AndroidImportance;
    await Notifications.setNotificationChannelAsync('reminders', { name: 'التذكيرات', importance: HIGH });
    await Notifications.setNotificationChannelAsync('alerts', { name: 'تنبيهات الطقس', importance: MAX });
  }
  const p = await Notifications.requestPermissionsAsync();
  return p.granted ? 'granted' : 'denied';
}

/** Replace Baydar's scheduled notifications with the next reminders. Safe to call often. */
export async function syncReminders(list: Reminder[]): Promise<number> {
  if (!canNotify || (await permission()) !== 'granted') return 0;
  const old = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(old.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const next = list.slice(0, MAX_SCHEDULED);
  for (const r of next) {
    const content = { title: r.title, body: r.body, data: { route: r.route ?? '/' }, sound: true };
    const channelId = 'reminders';
    await Notifications.scheduleNotificationAsync({
      identifier: PREFIX + r.id,
      content,
      trigger: r.daily
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r.at.getHours(), minute: r.at.getMinutes(), channelId }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId },
    });
  }
  return next.length;
}

export async function testNotification() {
  if (!canNotify) return;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'بيدر', body: 'هكذا تصلك التذكيرات.', data: { route: '/account/reminders' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: 'reminders' },
  });
}

/** Expo push token for server alerts (frost). Null in Expo Go, on the web, or before `eas init` adds a project id. */
export async function pushToken(): Promise<string | null> {
  if (!canNotify || (await permission()) !== 'granted') return null;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  try { return (await Notifications.getExpoPushTokenAsync({ projectId })).data; } catch { return null; }
}

/** Open the screen a tapped notification points to. Returns an unsubscribe function. */
export function onNotificationTap(open: (route: string) => void): () => void {
  if (!canNotify) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const route = (r.notification.request.content.data as { route?: unknown } | null)?.route;
    if (typeof route === 'string' && route.startsWith('/')) open(route);
  });
  return () => sub.remove();
}
