import { useEffect, useState } from 'react';
import { isCapacitorNative } from '../utils/capacitorBridge';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let removeNetworkListener: (() => Promise<void>) | undefined;
    let cancelled = false;

    if (isCapacitorNative()) {
      void import('@capacitor/network')
        .then(async ({ Network }) => {
          if (cancelled) return;
          const initial = await Network.getStatus();
          if (!cancelled) {
            setIsOnline(initial.connected);
          }
          const handle = await Network.addListener('networkStatusChange', (status) => {
            if (!cancelled) {
              setIsOnline(status.connected);
            }
          });
          removeNetworkListener = () => handle.remove();
        })
        .catch(() => {
          // Fallback cleanly to window online/offline events
        });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (removeNetworkListener) {
        void removeNetworkListener();
      }
    };
  }, []);

  return isOnline;
}
