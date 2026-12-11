import { COLLEGE_LOGO_URL } from '../data/seedData';

export type BrowserNotifPermission = NotificationPermission | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): BrowserNotifPermission {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifPermission> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function triggerBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body: params.body,
    icon: COLLEGE_LOGO_URL,
    badge: COLLEGE_LOGO_URL,
    tag: params.tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
    new Notification(params.title, options);
    return true;
  } catch {
    return false;
  }
}

const READ_NOTIFS_PREFIX = 'edukhr_read_notifs_v1_';

export function loadDismissedNotifIds(userKey: string): string[] {
  try {
    const raw = localStorage.getItem(`${READ_NOTIFS_PREFIX}${userKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveDismissedNotifIds(userKey: string, ids: string[]): void {
  try {
    // Keep most recent 200 dismissed IDs to prevent unbounded localStorage growth
    localStorage.setItem(`${READ_NOTIFS_PREFIX}${userKey}`, JSON.stringify(ids.slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
}
