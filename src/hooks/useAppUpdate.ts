import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  isNativeAndroid,
  nativeCancelAppUpdateDownload,
  nativeCheckForAppUpdate,
  nativeGetUpdateSettings,
  nativeInstallAppUpdate,
  nativeOpenInstallPermissionSettings,
  nativePauseAppUpdateDownload,
  nativeSetUpdateSettings,
  nativeSkipAppUpdateVersion,
  nativeStartAppUpdateDownload,
  subscribeAppUpdateProgress,
  type AppUpdateDownloadState,
  type NativeUpdateReleaseInfo,
} from '../utils/nativeBridge';

const GITHUB_LATEST_API =
  'https://api.github.com/repos/khandakarsabbir01/Prodialer0/releases/latest';
const PREFS_STORAGE_KEY = 'prodialer_update_prefs_v1';

interface StoredUpdatePrefs {
  autoCheck: boolean;
  autoDownloadWifi: boolean;
  allowMobileData: boolean;
  skippedVersionCode: number;
  lastCheckedMs: number;
}

function loadPrefs(): StoredUpdatePrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const p = JSON.parse(raw) as Partial<StoredUpdatePrefs>;
    return {
      autoCheck: typeof p.autoCheck === 'boolean' ? p.autoCheck : true,
      autoDownloadWifi: typeof p.autoDownloadWifi === 'boolean' ? p.autoDownloadWifi : false,
      allowMobileData: typeof p.allowMobileData === 'boolean' ? p.allowMobileData : true,
      skippedVersionCode: typeof p.skippedVersionCode === 'number' ? p.skippedVersionCode : 0,
      lastCheckedMs: typeof p.lastCheckedMs === 'number' ? p.lastCheckedMs : 0,
    };
  } catch {
    return {
      autoCheck: true,
      autoDownloadWifi: false,
      allowMobileData: true,
      skippedVersionCode: 0,
      lastCheckedMs: 0,
    };
  }
}

function savePrefs(prefs: StoredUpdatePrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function parseVersionCodeFromTag(tag: string): number {
  const clean = tag.trim().replace(/^[vV]/, '');
  const parts = clean.split('.');
  const last = (parts[parts.length - 1] ?? '').replace(/[^0-9]/g, '');
  const num = Number.parseInt(last, 10);
  return Number.isFinite(num) ? num : 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface AppUpdateState {
  isNative: boolean;
  updateAvailable: boolean;
  dialogOpen: boolean;
  offlineReady: boolean;
  checking: boolean;
  autoCheck: boolean;
  autoDownloadWifi: boolean;
  allowMobileData: boolean;
  currentVersionName: string;
  currentVersionCode: number;
  latestVersionName: string;
  latestVersionCode: number;
  latestTag: string;
  releaseNotes: string;
  apkUrl: string;
  apkSize: number;
  sha256: string;
  lastCheckedAt: string | null;
  statusText: string | null;
  downloadState: AppUpdateDownloadState;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  percent: number;
  downloadError: string | null;
  needsInstallPermission: boolean;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  applyUpdate: () => void;
  startDownload: (resume?: boolean) => Promise<void>;
  pauseDownload: () => Promise<void>;
  cancelDownload: () => Promise<void>;
  installUpdate: () => Promise<void>;
  openInstallPermission: () => Promise<void>;
  dismissDialog: (skipThisVersion?: boolean) => void;
  openDialog: () => void;
  updatePreferences: (patch: {
    autoCheck?: boolean;
    autoDownloadWifi?: boolean;
    allowMobileData?: boolean;
  }) => Promise<void>;
}

export function useAppUpdate(): AppUpdateState {
  const initialPrefs = useRef<StoredUpdatePrefs>(loadPrefs());
  const [isNative, setIsNative] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [checking, setChecking] = useState(false);

  const [autoCheck, setAutoCheck] = useState(initialPrefs.current.autoCheck);
  const [autoDownloadWifi, setAutoDownloadWifi] = useState(initialPrefs.current.autoDownloadWifi);
  const [allowMobileData, setAllowMobileData] = useState(initialPrefs.current.allowMobileData);
  const skippedCodeRef = useRef(initialPrefs.current.skippedVersionCode);

  const [currentVersionName, setCurrentVersionName] = useState('1.0.0');
  const [currentVersionCode, setCurrentVersionCode] = useState(0);
  const [latestVersionName, setLatestVersionName] = useState('');
  const [latestVersionCode, setLatestVersionCode] = useState(0);
  const [latestTag, setLatestTag] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [apkUrl, setApkUrl] = useState('');
  const [apkSize, setApkSize] = useState(0);
  const [sha256, setSha256] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(() => {
    const ms = initialPrefs.current.lastCheckedMs;
    return ms > 0 ? new Date(ms).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
  });
  const [statusText, setStatusText] = useState<string | null>(null);

  const [downloadState, setDownloadState] = useState<AppUpdateDownloadState>('idle');
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [speedBps, setSpeedBps] = useState(0);
  const [percent, setPercent] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [needsInstallPermission, setNeedsInstallPermission] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastCheckDoneRef = useRef(false);

  const applyCheckedInfo = useCallback(
    (info: NativeUpdateReleaseInfo, silent: boolean) => {
      const checkedMs = info.checkedAtMs || Date.now();
      setLastCheckedAt(
        new Date(checkedMs).toLocaleString([], {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
      if (info.currentVersionName) setCurrentVersionName(info.currentVersionName);
      if (typeof info.currentVersionCode === 'number') setCurrentVersionCode(info.currentVersionCode);
      if (info.versionName) setLatestVersionName(info.versionName);
      if (typeof info.versionCode === 'number') setLatestVersionCode(info.versionCode);
      if (info.tagName) setLatestTag(info.tagName);
      if (typeof info.releaseNotes === 'string') setReleaseNotes(info.releaseNotes);
      if (typeof info.apkUrl === 'string') setApkUrl(info.apkUrl);
      if (typeof info.apkSize === 'number') setApkSize(info.apkSize);
      if (typeof info.sha256 === 'string') setSha256(info.sha256);

      savePrefs({
        autoCheck,
        autoDownloadWifi,
        allowMobileData,
        skippedVersionCode: skippedCodeRef.current,
        lastCheckedMs: checkedMs,
      });

      if (info.updateAvailable) {
        setUpdateAvailable(true);
        setStatusText(`v${info.versionName || info.tagName} available.`);
        const code = info.versionCode ?? 0;
        if (!silent || code === 0 || code !== skippedCodeRef.current) {
          setDialogOpen(true);
        }
      } else {
        setUpdateAvailable(false);
        setStatusText('You are on the latest version.');
      }
    },
    [allowMobileData, autoCheck, autoDownloadWifi]
  );

  const checkForUpdates = useCallback(
    async (silent = false) => {
      setChecking(true);
      if (!silent) setStatusText(null);
      try {
        if (isNativeAndroid()) {
          const info = await nativeCheckForAppUpdate();
          if (info && info.ok) {
            applyCheckedInfo(info, silent);
          } else if (info?.offline) {
            if (!silent) setStatusText('No internet connection. Try again later.');
          } else if (!silent) {
            setStatusText(info?.error || 'Could not reach GitHub Releases right now.');
          }
          return;
        }

        // Web / PWA: check SW update and also query latest GitHub Release metadata
        const reg =
          registrationRef.current ??
          (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
            ? await navigator.serviceWorker.getRegistration()
            : undefined);

        if (reg) {
          registrationRef.current = reg;
          await reg.update().catch(() => {});
          if (reg.waiting || reg.installing) {
            setUpdateAvailable(true);
            setStatusText('New web version ready. Tap Update Now to apply.');
          }
        }

        if (typeof navigator === 'undefined' || navigator.onLine) {
          const res = await fetch(GITHUB_LATEST_API, {
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (res.ok) {
            const rel = (await res.json()) as {
              tag_name?: string;
              body?: string;
              assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
            };
            const tag = (rel.tag_name || '').trim();
            const apkAsset = rel.assets?.find((a) =>
              (a.name || '').toLowerCase().endsWith('.apk')
            );
            const checkedMs = Date.now();
            setLatestTag(tag);
            setLatestVersionName(tag.replace(/^[vV]/, ''));
            setLatestVersionCode(parseVersionCodeFromTag(tag));
            setReleaseNotes((rel.body || '').trim());
            setApkUrl(apkAsset?.browser_download_url || '');
            setApkSize(apkAsset?.size || 0);
            setLastCheckedAt(
              new Date(checkedMs).toLocaleString([], {
                month: 'short',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            );
            if (!reg?.waiting && !reg?.installing && !silent) {
              setStatusText('Web app is up to date.');
            }
          } else if (!silent) {
            setStatusText('Could not reach GitHub Releases right now.');
          }
        } else if (!silent) {
          setStatusText('Offline — updates will resume when online.');
        }
      } catch {
        if (!silent) setStatusText('Could not check right now. Please try again.');
      } finally {
        setChecking(false);
      }
    },
    [applyCheckedInfo]
  );

  // Hydrate native updater settings + subscribe to live download progress events
  useEffect(() => {
    const native = isNativeAndroid();
    setIsNative(native);

    if (native) {
      void nativeGetUpdateSettings().then((s) => {
        if (!s) return;
        setAutoCheck(s.autoCheck);
        setAutoDownloadWifi(s.autoDownloadWifi);
        setAllowMobileData(s.allowMobileData);
        setCurrentVersionName(s.currentVersionName || '1.0.0');
        setCurrentVersionCode(s.currentVersionCode || 0);
        if (s.latestVersionName) setLatestVersionName(s.latestVersionName);
        if (s.latestVersionCode) setLatestVersionCode(s.latestVersionCode);
        if (s.latestTag) setLatestTag(s.latestTag);
        if (s.latestNotes) setReleaseNotes(s.latestNotes);
        if (s.latestApkUrl) setApkUrl(s.latestApkUrl);
        if (s.latestSize) setApkSize(s.latestSize);
        if (s.latestSha256) setSha256(s.latestSha256);
        if (s.lastCheckedMs > 0) {
          setLastCheckedAt(
            new Date(s.lastCheckedMs).toLocaleString([], {
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          );
        }
        skippedCodeRef.current = s.skippedVersionCode || 0;
        setNeedsInstallPermission(!s.canRequestInstallPackages);
        setDownloadState(s.downloadState || 'idle');
        setDownloadedBytes(s.downloadedBytes || 0);
        setTotalBytes(s.totalBytes || 0);
        setSpeedBps(s.speedBps || 0);
        if (s.lastDownloadError) setDownloadError(s.lastDownloadError);
        if (s.latestVersionCode > s.currentVersionCode && s.latestApkUrl) {
          setUpdateAvailable(true);
        }
        if (s.autoCheck && !lastCheckDoneRef.current) {
          lastCheckDoneRef.current = true;
          window.setTimeout(() => {
            void checkForUpdates(true);
          }, 2500);
        }
      });

      const unsub = subscribeAppUpdateProgress((evt) => {
        setDownloadState(evt.state);
        setDownloadedBytes(evt.downloadedBytes || 0);
        setTotalBytes(evt.totalBytes || 0);
        setSpeedBps(evt.speedBps || 0);
        setPercent(evt.percent || 0);
        setDownloadError(evt.error || null);
        if (evt.state === 'ready') {
          setStatusText('Update verified and ready to install.');
          setDialogOpen(true);
        }
      });
      return () => unsub();
    }

    // Web / PWA service worker registration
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
          window.setInterval(() => {
            registration.update().catch(() => {});
          }, 15 * 60_000);
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // Service worker unsupported
    }
    return undefined;
  }, [checkForUpdates]);

  const startDownload = useCallback(
    async (resume = false) => {
      if (!isNativeAndroid()) {
        if (apkUrl) {
          window.open(apkUrl, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      if (!apkUrl) {
        setDownloadState('error');
        setDownloadError('Download URL is missing for this release.');
        return;
      }
      setDownloadError(null);
      setNeedsInstallPermission(false);
      const res = await nativeStartAppUpdateDownload({
        url: apkUrl,
        sha256,
        size: apkSize,
        resume,
      });
      if (!res.started) {
        setDownloadState('error');
        setDownloadError(res.error || 'Could not start APK download.');
      }
    },
    [apkSize, apkUrl, sha256]
  );

  const pauseDownload = useCallback(async () => {
    await nativePauseAppUpdateDownload();
  }, []);

  const cancelDownload = useCallback(async () => {
    await nativeCancelAppUpdateDownload();
    setDownloadState('idle');
    setDownloadedBytes(0);
    setSpeedBps(0);
    setPercent(0);
    setDownloadError(null);
  }, []);

  const installUpdate = useCallback(async () => {
    if (!isNativeAndroid()) {
      if (updateSWRef.current) {
        updateSWRef.current(true).catch(() => window.location.reload());
      } else {
        window.location.reload();
      }
      return;
    }
    const res = await nativeInstallAppUpdate();
    if (!res.started) {
      if (res.needsPermission) {
        setNeedsInstallPermission(true);
      }
      setDownloadError(res.error || 'Could not open Android Package Installer.');
    }
  }, []);

  const openInstallPermission = useCallback(async () => {
    await nativeOpenInstallPermissionSettings();
    window.setTimeout(async () => {
      const s = await nativeGetUpdateSettings();
      if (s) setNeedsInstallPermission(!s.canRequestInstallPackages);
    }, 1000);
  }, []);

  const applyUpdate = useCallback(() => {
    if (isNativeAndroid()) {
      setDialogOpen(true);
      if (downloadState === 'ready') {
        void installUpdate();
      } else if (downloadState === 'paused') {
        void startDownload(true);
      } else if (downloadState !== 'downloading' && downloadState !== 'verifying') {
        void startDownload(false);
      }
      return;
    }
    if (updateSWRef.current) {
      updateSWRef.current(true).catch(() => {
        window.location.reload();
      });
    } else {
      window.location.reload();
    }
  }, [downloadState, installUpdate, startDownload]);

  const dismissDialog = useCallback(
    (skipThisVersion = false) => {
      setDialogOpen(false);
      if (skipThisVersion && latestVersionCode > 0) {
        skippedCodeRef.current = latestVersionCode;
        savePrefs({
          autoCheck,
          autoDownloadWifi,
          allowMobileData,
          skippedVersionCode: latestVersionCode,
          lastCheckedMs: Date.now(),
        });
        if (isNativeAndroid()) {
          void nativeSkipAppUpdateVersion(latestVersionCode);
        }
      }
    },
    [allowMobileData, autoCheck, autoDownloadWifi, latestVersionCode]
  );

  const openDialog = useCallback(() => setDialogOpen(true), []);

  const updatePreferences = useCallback(
    async (patch: {
      autoCheck?: boolean;
      autoDownloadWifi?: boolean;
      allowMobileData?: boolean;
    }) => {
      const nextAuto = patch.autoCheck ?? autoCheck;
      const nextWifi = patch.autoDownloadWifi ?? autoDownloadWifi;
      const nextMobile = patch.allowMobileData ?? allowMobileData;
      setAutoCheck(nextAuto);
      setAutoDownloadWifi(nextWifi);
      setAllowMobileData(nextMobile);
      savePrefs({
        autoCheck: nextAuto,
        autoDownloadWifi: nextWifi,
        allowMobileData: nextMobile,
        skippedVersionCode: skippedCodeRef.current,
        lastCheckedMs: initialPrefs.current.lastCheckedMs,
      });
      if (isNativeAndroid()) {
        await nativeSetUpdateSettings({
          autoCheck: nextAuto,
          autoDownloadWifi: nextWifi,
          allowMobileData: nextMobile,
        });
      }
    },
    [allowMobileData, autoCheck, autoDownloadWifi]
  );

  return {
    isNative,
    updateAvailable,
    dialogOpen,
    offlineReady,
    checking,
    autoCheck,
    autoDownloadWifi,
    allowMobileData,
    currentVersionName,
    currentVersionCode,
    latestVersionName,
    latestVersionCode,
    latestTag,
    releaseNotes,
    apkUrl,
    apkSize,
    sha256,
    lastCheckedAt,
    statusText,
    downloadState,
    downloadedBytes,
    totalBytes,
    speedBps,
    percent,
    downloadError,
    needsInstallPermission,
    checkForUpdates,
    applyUpdate,
    startDownload,
    pauseDownload,
    cancelDownload,
    installUpdate,
    openInstallPermission,
    dismissDialog,
    openDialog,
    updatePreferences,
  };
}
