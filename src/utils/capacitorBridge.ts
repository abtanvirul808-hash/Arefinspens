import { Capacitor } from '@capacitor/core';

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function hideNativeSplashScreen(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    // Non-blocking on platforms without SplashScreen plugin
  }
}

export async function syncNativeStatusBar(theme: 'dark' | 'light'): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    if (theme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#050505' }).catch(() => {});
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#ffffff' }).catch(() => {});
    }
  } catch {
    // Non-blocking
  }
}
