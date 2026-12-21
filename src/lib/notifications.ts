import { getNativeLocalNotifications, isNativeCapacitor } from './platform';

export type NotificationKind = 'approval' | 'announcement' | 'system' | 'update';

export interface AppNotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAtIso: string;
  read: boolean;
  actionUrl?: string;
  actionLabel?: string;
}

const NOTIF_ENABLED_KEY = 'testforge_notif_enabled_v1';
const NOTIF_PROMPT_SEEN_KEY = 'testforge_notif_prompt_seen_v1';
const NOTIF_INBOX_KEY = 'testforge_notif_inbox_v1';
const SEEN_NOTES_KEY = 'testforge_seen_notes_v1';
const LAST_APPROVAL_PREFIX = 'testforge_last_approval_v1:';
const MAX_INBOX_ITEMS = 30;

export type DeviceNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

function mapNativePermission(
  display: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale'
): DeviceNotificationPermission {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

function stableNotificationId(tag?: string): number {
  if (!tag) {
    return (Math.floor(Date.now()) % 2000000000) + 1;
  }
  let hash = 0;
  for (let i = 0; i < tag.length; i += 1) {
    hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2000000000) + 1;
}

export function getDeviceNotificationPermission(): DeviceNotificationPermission {
  if (getNativeLocalNotifications()) {
    // Async checkDeviceNotificationPermission() resolves the exact Android permission right after mount
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function checkDeviceNotificationPermission(): Promise<DeviceNotificationPermission> {
  const native = getNativeLocalNotifications();
  if (native) {
    try {
      const status = await native.checkPermissions();
      return mapNativePermission(status.display);
    } catch {
      return 'unsupported';
    }
  }
  return getDeviceNotificationPermission();
}

export function loadNotificationsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(NOTIF_ENABLED_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveNotificationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIF_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function hasSeenNotificationPrompt(): boolean {
  try {
    return localStorage.getItem(NOTIF_PROMPT_SEEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markNotificationPromptSeen(): void {
  try {
    localStorage.setItem(NOTIF_PROMPT_SEEN_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (isNativeCapacitor()) return null;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export async function requestDeviceNotificationPermission(): Promise<DeviceNotificationPermission> {
  const native = getNativeLocalNotifications();
  if (native) {
    try {
      const status = await native.requestPermissions();
      const mapped = mapNativePermission(status.display);
      if (mapped === 'granted') {
        saveNotificationsEnabled(true);
      }
      markNotificationPromptSeen();
      return mapped;
    } catch {
      markNotificationPromptSeen();
      return await checkDeviceNotificationPermission();
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      saveNotificationsEnabled(true);
      await registerNotificationServiceWorker();
    }
    markNotificationPromptSeen();
    return result;
  } catch {
    markNotificationPromptSeen();
    return getDeviceNotificationPermission();
  }
}

export async function showDeviceNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (!loadNotificationsEnabled()) return false;

  const cleanTitle = title.trim().slice(0, 100) || 'TestForge by Hf';
  const cleanBody = body.trim().slice(0, 300);

  const native = getNativeLocalNotifications();
  if (native) {
    try {
      const perm = await native.checkPermissions();
      if (perm.display !== 'granted') return false;
      await native.schedule({
        notifications: [
          {
            id: stableNotificationId(tag),
            title: cleanTitle,
            body: cleanBody,
            schedule: {
              at: new Date(Date.now() + 250),
              allowWhileIdle: true,
            },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  // Prefer Service Worker showNotification (required on Android Chrome for reliable notifications)
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(cleanTitle, {
          body: cleanBody,
          tag: tag || undefined,
          renotify: Boolean(tag),
        } as NotificationOptions);
        return true;
      }
    }
  } catch {
    // fall through to window Notification
  }

  try {
    new Notification(cleanTitle, {
      body: cleanBody,
      tag: tag || undefined,
    });
    return true;
  } catch {
    return false;
  }
}

export function loadNotificationInbox(): AppNotificationItem[] {
  try {
    const raw = localStorage.getItem(NOTIF_INBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string')
      .slice(0, MAX_INBOX_ITEMS);
  } catch {
    return [];
  }
}

export function saveNotificationInbox(items: AppNotificationItem[]): void {
  try {
    localStorage.setItem(NOTIF_INBOX_KEY, JSON.stringify(items.slice(0, MAX_INBOX_ITEMS)));
  } catch {
    // ignore storage errors
  }
}

export function loadSeenNoteIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSeenNoteIds(ids: string[]): void {
  try {
    localStorage.setItem(SEEN_NOTES_KEY, JSON.stringify(Array.from(new Set(ids)).slice(-100)));
  } catch {
    // ignore storage errors
  }
}

export function loadLastKnownApproval(email: string): boolean | null {
  try {
    const raw = localStorage.getItem(`${LAST_APPROVAL_PREFIX}${email.trim().toLowerCase()}`);
    if (raw === 'approved') return true;
    if (raw === 'unapproved') return false;
    return null;
  } catch {
    return null;
  }
}

export function saveLastKnownApproval(email: string, approved: boolean): void {
  try {
    localStorage.setItem(
      `${LAST_APPROVAL_PREFIX}${email.trim().toLowerCase()}`,
      approved ? 'approved' : 'unapproved'
    );
  } catch {
    // ignore storage errors
  }
}
