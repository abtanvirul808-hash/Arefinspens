import type { CapacitorConfig } from '@capacitor/cli';

const LIVE_STORE_URL =
  process.env.CAPACITOR_SERVER_URL?.trim() || 'https://arefinmart.vercel.app';

let liveHost = 'arefinmart.vercel.app';
try {
  liveHost = new URL(LIVE_STORE_URL).hostname;
} catch {
  // Keep default Vercel host
}

const config: CapacitorConfig = {
  appId: 'com.arefinmart.app',
  appName: 'Arefin Mart',
  webDir: 'dist',
  backgroundColor: '#050505',
  server: {
    // Load the live Vercel storefront directly so website updates appear automatically
    // without rebuilding or reinstalling the APK.
    url: LIVE_STORE_URL,
    androidScheme: 'https',
    // Bundled local fallback page inside APK (assets/public/offline.html) when offline/unreachable
    errorPath: 'offline.html',
    allowNavigation: Array.from(
      new Set([
        liveHost,
        'arefinmart.vercel.app',
        '*.vercel.app',
        'arefin-mart.firebaseapp.com',
        '*.firebaseapp.com',
        'accounts.google.com',
        '*.google.com',
        '*.googleusercontent.com',
        'apis.google.com',
      ])
    ),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#050505',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050505',
      overlaysWebView: false,
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
