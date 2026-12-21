import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativeLocalNotifications() {
  return isNativeCapacitor() ? LocalNotifications : null;
}

export async function applyNativeSystemBars(theme: 'light' | 'paper' | 'dark', bgColor: string): Promise<void> {
  if (!isNativeCapacitor()) return;
  const isDark = theme === 'dark';
  try {
    await SystemBars.setStyle({
      style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    });
  } catch {
    // ignore on older Android WebView / plugins
  }
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    // ignored on Android 16+ enforced edge-to-edge
  }
  try {
    await StatusBar.setBackgroundColor({ color: bgColor });
  } catch {
    // ignored on Android 16+ enforced edge-to-edge
  }
  try {
    await StatusBar.setStyle({
      style: isDark ? Style.Dark : Style.Light,
    });
  } catch {
    // ignore if unsupported
  }
}
