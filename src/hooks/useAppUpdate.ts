import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { isNativeAndroid } from '../utils/nativeBridge';

export interface AppUpdateState {
  updateAvailable: boolean;
  offlineReady: boolean;
  checking: boolean;
  lastCheckedAt: string | null;
  statusText: string | null;
  checkForUpdates: () => Promise<void>;
  applyUpdate: () => void;
}

export function useAppUpdate(): AppUpdateState {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    // Do not register a web service worker inside the native Android APK WebView
    if (isNativeAndroid()) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateAvailable(true);
          setStatusText('New update ready to install.');
        },
        onOfflineReady() {
          setOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          registrationRef.current = registration;
          // Auto-check for new versions every 15 minutes
          window.setInterval(() => {
            registration.update().catch(() => {});
          }, 15 * 60_000);
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // Service worker not supported in this browser context
    }
  }, []);

  const checkForUpdates = useCallback(async () => {
    setChecking(true);
    setStatusText(null);
    try {
      const reg =
        registrationRef.current ??
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : undefined);

      if (reg) {
        registrationRef.current = reg;
        await reg.update();
        if (reg.waiting || reg.installing) {
          setUpdateAvailable(true);
          setStatusText('New version found. Tap Update Now to apply.');
        } else {
          setStatusText('You are on the latest version.');
        }
      } else {
        // Fallback: force a clean reload if no SW registration exists yet
        setStatusText('App is up to date.');
      }
      setLastCheckedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch {
      setStatusText('Could not check right now. Please try again.');
    } finally {
      setChecking(false);
    }
  }, []);

  const applyUpdate = useCallback(() => {
    if (updateSWRef.current) {
      updateSWRef.current(true).catch(() => {
        window.location.reload();
      });
    } else {
      window.location.reload();
    }
  }, []);

  return {
    updateAvailable,
    offlineReady,
    checking,
    lastCheckedAt,
    statusText,
    checkForUpdates,
    applyUpdate,
  };
}
