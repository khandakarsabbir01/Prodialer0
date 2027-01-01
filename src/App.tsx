import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Grid3x3,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Phone,
  RefreshCw,
  Settings,
  Sun,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ActiveCall,
  AppSettings,
  BlockedNumber,
  CallRecord,
  CallReminder,
  Contact,
  EmergencyContact,
  ExtendedView,
  MainTab,
  NetworkEvent,
  NetworkSnapshot,
  RoutingRules,
  SimAccount,
  SipAccount,
  SipEventLog,
  SmsThread,
  SpeedDialMap,
  ToastMessage,
} from './types/prodialer';
import {
  INITIAL_BLOCKED_NUMBERS,
  INITIAL_CALL_HISTORY,
  INITIAL_CONTACTS,
  INITIAL_EMERGENCY_CONTACTS,
  INITIAL_ROUTING_RULES,
  INITIAL_SETTINGS,
  INITIAL_SIM_ACCOUNTS,
  INITIAL_SIP_ACCOUNTS,
  INITIAL_SMS_THREADS,
  INITIAL_SPEED_DIAL,
} from './data/seedData';
import { I18N } from './data/i18n';
import {
  createSessionId,
  exportContactsAsVcf,
  generateId,
  normalizePhone,
  parseVcfContacts,
} from './utils/format';
import {
  playRingtoneBurst,
  startIncomingRingtone,
  stopIncomingRingtone,
} from './utils/audio';
import { DialerView } from './components/DialerView';
import { ContactsView } from './components/ContactsView';
import { HistoryView } from './components/HistoryView';
import { SmsView } from './components/SmsView';
import { DashboardView } from './components/DashboardView';
import { SipView } from './components/SipView';
import { SettingsView } from './components/SettingsView';
import { AppUpdateDialog } from './components/AppUpdateDialog';
import { ActiveCallOverlay } from './components/ActiveCallOverlay';
import { AppLockScreen } from './components/AppLockScreen';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { PermissionGateModal } from './components/PermissionGateModal';
import { useAppUpdate } from './hooks/useAppUpdate';
import {
  detectDefaultCountryFromLocale,
  findCountryByIso,
  phonesMatchExact,
} from './data/countryCodes';
import {
  isNativeAndroid,
  nativeAddDeviceContact,
  nativeCheckSipServer,
  nativeGetDeviceCallLog,
  nativeGetDeviceContacts,
  nativeGetDeviceCountryIso,
  nativeGetDeviceInfo,
  nativeForceReconnectSip,
  nativeGetDefaultRingtoneInfo,
  nativeGetLaunchNumber,
  nativeGetNetworkInfo,
  nativeGetPermissionStatus,
  nativeGetSimCards,
  nativeGetSipRuntimeStatus,
  nativeOpenAppSettings,
  nativeOpenAutostartSettings,
  nativeOpenDefaultDialerPrompt,
  nativeOpenOverlayAndLockScreenSettings,
  nativeAnswerCall,
  nativeGetActiveCall,
  nativeHangupCall,
  nativePickSystemRingtone,
  nativePlaceCall,
  nativePlaceSipCall,
  nativePlayRingtone,
  nativeRegisterSipAccounts,
  nativeRejectCall,
  nativeRequestBatteryOptimization,
  nativeRequestPermissions,
  nativeSendDtmf,
  nativeSendSms,
  nativeSetCallBluetooth,
  nativeSetCallHold,
  nativeSetCallMuted,
  nativeSetCallSpeaker,
  nativeSetSystemBarsTheme,
  nativeStopRingtone,
  nativeUpdateSipStatusNotification,
  subscribeNativeCallState,
  subscribeSipRegistrationState,
  type NativeCallStateEvent,
  type NativeDeviceInfo,
  type NativePermissionStatus,
  type SipRuntimeStatus,
} from './utils/nativeBridge';
import {
  decryptBackupEnvelope,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from './utils/security';

const STORAGE_KEY = 'prodialer_state_v1';
const AUTOSTART_CONFIRMED_KEY = 'prodialer_autostart_done_v1';

interface PersistedState {
  contacts: Contact[];
  callHistory: CallRecord[];
  sipAccounts: SipAccount[];
  routingRules: RoutingRules;
  smsThreads: SmsThread[];
  blockedNumbers: BlockedNumber[];
  speedDial: SpeedDialMap;
  emergencyContacts: EmergencyContact[];
  settings: AppSettings;
  callNotes?: Record<string, string>;
  reminders?: CallReminder[];
  sipLogs?: SipEventLog[];
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : INITIAL_CONTACTS,
      callHistory: Array.isArray(parsed.callHistory) ? parsed.callHistory : INITIAL_CALL_HISTORY,
      sipAccounts: Array.isArray(parsed.sipAccounts) ? parsed.sipAccounts : INITIAL_SIP_ACCOUNTS,
      routingRules: parsed.routingRules ? { ...INITIAL_ROUTING_RULES, ...parsed.routingRules } : INITIAL_ROUTING_RULES,
      smsThreads: Array.isArray(parsed.smsThreads) ? parsed.smsThreads : INITIAL_SMS_THREADS,
      blockedNumbers: Array.isArray(parsed.blockedNumbers) ? parsed.blockedNumbers : INITIAL_BLOCKED_NUMBERS,
      speedDial: parsed.speedDial ? parsed.speedDial : INITIAL_SPEED_DIAL,
      emergencyContacts: Array.isArray(parsed.emergencyContacts) ? parsed.emergencyContacts : INITIAL_EMERGENCY_CONTACTS,
      settings: parsed.settings ? { ...INITIAL_SETTINGS, ...parsed.settings } : INITIAL_SETTINGS,
      callNotes: parsed.callNotes && typeof parsed.callNotes === 'object' ? parsed.callNotes : {},
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      sipLogs: Array.isArray(parsed.sipLogs) ? parsed.sipLogs.slice(0, 100) : [],
    };
  } catch {
    return {
      contacts: INITIAL_CONTACTS,
      callHistory: INITIAL_CALL_HISTORY,
      sipAccounts: INITIAL_SIP_ACCOUNTS,
      routingRules: INITIAL_ROUTING_RULES,
      smsThreads: INITIAL_SMS_THREADS,
      blockedNumbers: INITIAL_BLOCKED_NUMBERS,
      speedDial: INITIAL_SPEED_DIAL,
      emergencyContacts: INITIAL_EMERGENCY_CONTACTS,
      settings: INITIAL_SETTINGS,
      callNotes: {},
      reminders: [],
      sipLogs: [],
    };
  }
}

export default function App() {
  const initial = useMemo(() => loadState(), []);

  const [contacts, setContacts] = useState<Contact[]>(initial.contacts);
  const [callHistory, setCallHistory] = useState<CallRecord[]>(initial.callHistory);
  const [sipAccounts, setSipAccounts] = useState<SipAccount[]>(initial.sipAccounts);
  const [routingRules, setRoutingRules] = useState<RoutingRules>(initial.routingRules);
  const [smsThreads, setSmsThreads] = useState<SmsThread[]>(initial.smsThreads);
  const [blockedNumbers, setBlockedNumbers] = useState<BlockedNumber[]>(initial.blockedNumbers);
  const [speedDial, setSpeedDial] = useState<SpeedDialMap>(initial.speedDial);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>(initial.emergencyContacts);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);
  const [callNotes, setCallNotes] = useState<Record<string, string>>(initial.callNotes ?? {});
  const [reminders, setReminders] = useState<CallReminder[]>(initial.reminders ?? []);
  const [sipLogs, setSipLogs] = useState<SipEventLog[]>(initial.sipLogs ?? []);
  const [networkSnapshot, setNetworkSnapshot] = useState<NetworkSnapshot>({
    connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
    type: 'other',
    source: 'browser',
  });
  const [networkEvents, setNetworkEvents] = useState<NetworkEvent[]>([]);
  const lastNetKeyRef = useRef<string>('');
  const notifiedRemindersRef = useRef<Set<string>>(new Set());
  const [isLocked, setIsLocked] = useState<boolean>(initial.settings.appLockEnabled);

  const [activeView, setActiveView] = useState<ExtendedView>('dialer');
  const [dialNumber, setDialNumber] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    initial.settings.defaultAccountId || 'none'
  );
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    initial.smsThreads[0]?.id ?? null
  );
  const [pendingPhoneForNewContact, setPendingPhoneForNewContact] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const appUpdate = useAppUpdate();

  const sipTimersRef = useRef<number[]>([]);
  const callConnectTimerRef = useRef<number | null>(null);
  const nativeBootstrappedRef = useRef(false);

  const [simAccounts, setSimAccounts] = useState<SimAccount[]>(INITIAL_SIM_ACCOUNTS);
  const [nativeApp, setNativeApp] = useState<boolean>(false);
  const [nativePerms, setNativePerms] = useState<NativePermissionStatus | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<NativeDeviceInfo | null>(null);
  const [pendingSimCall, setPendingSimCall] = useState<{
    number: string;
    contact?: Contact;
  } | null>(null);
  const [pendingAccountCall, setPendingAccountCall] = useState<{
    number: string;
    contact?: Contact;
  } | null>(null);
  const [rememberDefaultAccountGlobal, setRememberDefaultAccountGlobal] = useState(false);
  const [sipUnavailablePrompt, setSipUnavailablePrompt] = useState<{
    number: string;
    sipName: string;
    contact?: Contact;
  } | null>(null);
  const [rememberDefaultSimGlobal, setRememberDefaultSimGlobal] = useState(false);
  const contactsRef = useRef<Contact[]>(contacts);
  contactsRef.current = contacts;
  const sipAccountsRef = useRef<SipAccount[]>(sipAccounts);
  sipAccountsRef.current = sipAccounts;
  const [autostartConfirmed, setAutostartConfirmed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AUTOSTART_CONFIRMED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showBatterySetup, setShowBatterySetup] = useState<boolean>(false);
  const [gateDismissedAfterReady, setGateDismissedAfterReady] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('prodialer_setup_completed_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [sipRuntimeStatus, setSipRuntimeStatus] = useState<SipRuntimeStatus | null>(null);
  const t = I18N[settings.language];

  const refreshSipRuntimeStatus = useCallback(async () => {
    if (!isNativeAndroid()) return;
    const rt = await nativeGetSipRuntimeStatus();
    if (rt) setSipRuntimeStatus(rt);
  }, []);

  const pushToast = useCallback(
    (text: string, kind: ToastMessage['kind'] = 'info') => {
      const id = generateId('tst');
      setToasts((prev) => [...prev.slice(-2), { id, text, kind }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3200);
    },
    []
  );

  const appendSipLog = useCallback(
    (
      level: SipEventLog['level'],
      source: SipEventLog['source'],
      message: string,
      accountName?: string
    ) => {
      const entry: SipEventLog = {
        id: generateId('log'),
        timestamp: new Date().toISOString(),
        level,
        source,
        accountName,
        message,
      };
      setSipLogs((prev) => [entry, ...prev].slice(0, 100));
    },
    []
  );

  const refreshNetworkSnapshot = useCallback(async () => {
    let next: NetworkSnapshot | null = null;
    if (isNativeAndroid()) {
      const nativeNet = await nativeGetNetworkInfo();
      if (nativeNet) {
        next = {
          connected: nativeNet.connected,
          validated: nativeNet.validated,
          type: nativeNet.type || (nativeNet.connected ? 'other' : 'none'),
          metered: nativeNet.metered,
          downlinkMbps:
            typeof nativeNet.downlinkKbps === 'number' && nativeNet.downlinkKbps > 0
              ? nativeNet.downlinkKbps / 1000
              : undefined,
          source: 'native',
        };
      }
    }
    if (!next && typeof navigator !== 'undefined') {
      const conn = (
        navigator as Navigator & {
          connection?: { type?: string; effectiveType?: string; downlink?: number; rtt?: number };
        }
      ).connection;
      const connected = navigator.onLine;
      const rawType = conn?.type || '';
      const mappedType = !connected
        ? 'none'
        : rawType === 'wifi' || rawType === 'ethernet' || rawType === 'cellular'
          ? rawType
          : conn?.effectiveType
            ? 'cellular'
            : 'other';
      next = {
        connected,
        type: mappedType,
        downlinkMbps: conn?.downlink,
        rttMs: conn?.rtt,
        source: 'browser',
      };
    }
    if (!next) return;
    setNetworkSnapshot(next);
    const key = `${next.connected}:${next.type}`;
    if (lastNetKeyRef.current && lastNetKeyRef.current !== key) {
      const detail = next.connected
        ? `Connected via ${next.type.toUpperCase()}`
        : 'Internet connection lost';
      setNetworkEvents((prev) =>
        [
          {
            id: generateId('net'),
            timestamp: new Date().toISOString(),
            connected: next.connected,
            type: next.type,
            detail,
          },
          ...prev,
        ].slice(0, 20)
      );
      appendSipLog(next.connected ? 'info' : 'warning', 'network', detail);
      if (!next.connected) {
        pushToast(
          settings.language === 'bn'
            ? 'ইন্টারনেট সংযোগ বিচ্ছিন্ন হয়েছে।'
            : 'Internet connection lost.',
          'warning'
        );
      }
    }
    lastNetKeyRef.current = key;
  }, [appendSipLog, pushToast, settings.language]);

  useEffect(() => {
    void refreshNetworkSnapshot();
    const onOnline = () => void refreshNetworkSnapshot();
    const onOffline = () => void refreshNetworkSnapshot();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const conn = (
      navigator as Navigator & {
        connection?: {
          addEventListener?: (name: string, fn: () => void) => void;
          removeEventListener?: (name: string, fn: () => void) => void;
        };
      }
    ).connection;
    conn?.addEventListener?.('change', onOnline);
    const timer = window.setInterval(() => void refreshNetworkSnapshot(), 20000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      conn?.removeEventListener?.('change', onOnline);
      window.clearInterval(timer);
    };
  }, [refreshNetworkSnapshot]);

  // Check due call reminders every 30s
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      reminders.forEach((rem) => {
        if (rem.done || notifiedRemindersRef.current.has(rem.id)) return;
        const dueMs = Date.parse(rem.dueAt);
        if (Number.isFinite(dueMs) && dueMs <= now) {
          notifiedRemindersRef.current.add(rem.id);
          pushToast(
            `${settings.language === 'bn' ? 'রিমাইন্ডার:' : 'Reminder:'} ${rem.callerName || rem.phoneNumber} — ${rem.note}`,
            'info'
          );
        }
      });
    };
    checkDue();
    const id = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(id);
  }, [reminders, pushToast, settings.language]);

  // Persist to localStorage (keep ALL call logs in memory; cap only the localStorage cache copy on native Android so quota never breaks settings/SIP)
  useEffect(() => {
    try {
      const payload: PersistedState = {
        contacts,
        callHistory: isNativeAndroid() ? callHistory.slice(0, 300) : callHistory,
        sipAccounts,
        routingRules,
        smsThreads,
        blockedNumbers,
        speedDial,
        emergencyContacts,
        settings,
        callNotes,
        reminders,
        sipLogs: sipLogs.slice(0, 100),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    contacts,
    callHistory,
    sipAccounts,
    routingRules,
    smsThreads,
    blockedNumbers,
    speedDial,
    emergencyContacts,
    settings,
    callNotes,
    reminders,
    sipLogs,
  ]);

  // Auto-detect device/SIM country code automatically on launch
  useEffect(() => {
    let cancelled = false;
    const detectCountry = async () => {
      if (isNativeAndroid()) {
        const iso = await nativeGetDeviceCountryIso();
        const found = findCountryByIso(iso);
        if (found && !cancelled) {
          setSettings((prev) =>
            prev.callingCountryCode === found.code
              ? prev
              : {
                  ...prev,
                  callingCountryCode: found.code,
                  callingCountryName: found.name,
                }
          );
          return;
        }
      }
      const fallback = detectDefaultCountryFromLocale();
      if (!cancelled && fallback) {
        setSettings((prev) =>
          prev.callingCountryCode
            ? prev
            : {
                ...prev,
                callingCountryCode: fallback.code,
                callingCountryName: fallback.name,
              }
        );
      }
    };
    void detectCountry();
    return () => {
      cancelled = true;
    };
  }, []);

  // Stable signature covering ONLY real SIP credentials/network config + background service options
  // so status/latency updates from Java NEVER trigger a duplicate re-REGISTER loop!
  const sipConfigSignature = useMemo(() => {
    const accountsPart = sipAccounts.map((acc) => ({
      id: acc.id,
      name: acc.name,
      shortLabel: acc.shortLabel,
      host: acc.serverProxy || acc.domain,
      domain: acc.domain || acc.serverProxy,
      port: acc.port || 5060,
      transport: acc.transport || 'UDP',
      username: acc.username,
      authUsername: acc.authUsername || acc.username,
      password: acc.password,
      enabled: acc.enabled,
      callMode: acc.callMode || 'both',
      stunServer: acc.stunServer || '',
      turnServer: acc.turnServer || '',
      turnUsername: acc.turnUsername || '',
      turnPassword: acc.turnPassword || '',
    }));
    const optionsPart = {
      backgroundServiceEnabled: settings.sipBackgroundService ?? true,
      autoRegistration: settings.autoRegistration ?? true,
      autoReconnect: settings.autoReconnect ?? true,
      startOnBoot: settings.startSipOnBoot ?? true,
      backgroundCallNotification: settings.backgroundCallNotification ?? true,
    };
    return JSON.stringify({ accounts: accountsPart, options: optionsPart });
  }, [
    sipAccounts,
    settings.sipBackgroundService,
    settings.autoRegistration,
    settings.autoReconnect,
    settings.startSipOnBoot,
    settings.backgroundCallNotification,
  ]);

  // Register enabled SIP accounts & background service options with ProDialerSipEngine only when config changes
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const parsed = JSON.parse(sipConfigSignature);
    void nativeRegisterSipAccounts(parsed.accounts, parsed.options).then(() => {
      void refreshSipRuntimeStatus();
    });
  }, [sipConfigSignature, refreshSipRuntimeStatus]);

  // Receive live RFC 3261 SIP REGISTER results from ProDialerSipEngine
  useEffect(() => {
    if (!isNativeAndroid()) return;
    void refreshSipRuntimeStatus();
    return subscribeSipRegistrationState((ev) => {
      setSipAccounts((prev) =>
        prev.map((acc) =>
          acc.id === ev.accountId
            ? {
                ...acc,
                status: ev.status,
                latencyMs: ev.latencyMs ?? acc.latencyMs ?? null,
                lastError: ev.status === 'registered' ? null : ev.error ?? 'Registration failed',
                lastRegisteredAt:
                  ev.status === 'registered' ? new Date().toISOString() : acc.lastRegisteredAt,
              }
            : acc
        )
      );
      void refreshSipRuntimeStatus();
    });
  }, [refreshSipRuntimeStatus]);

  // Sync Tailwind dark class, accent colour theme, and OLED pure black mode
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldDark =
      settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', shouldDark);
    root.setAttribute('data-accent', settings.accentTheme || 'ocean');
    root.setAttribute('data-oled', settings.pureBlackOled ? 'true' : 'false');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        shouldDark ? (settings.pureBlackOled ? '#000000' : '#060B14') : '#F4F7FB'
      );
    }
    if (isNativeAndroid()) {
      const barHex = shouldDark ? (settings.pureBlackOled ? '#000000' : '#0C1424') : '#FFFFFF';
      void nativeSetSystemBarsTheme(shouldDark, barHex);
    }
  }, [settings.theme, settings.accentTheme, settings.pureBlackOled]);

  // Handle tel: protocol handler (?dial=...) and PWA shortcut (?tab=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const dialParam = params.get('dial');
      if (
        tabParam === 'dialer' ||
        tabParam === 'contacts' ||
        tabParam === 'history' ||
        tabParam === 'sip' ||
        tabParam === 'settings' ||
        tabParam === 'sms'
      ) {
        setActiveView(tabParam);
      }
      if (dialParam) {
        const cleaned = decodeURIComponent(dialParam).replace(/^tel:/i, '').trim();
        if (cleaned) {
          setDialNumber(cleaned);
          setActiveView('dialer');
        }
      }
    } catch {
      // Ignore malformed query strings
    }
  }, []);

  const refreshNativeData = useCallback(
    async (silent = false) => {
      if (!isNativeAndroid()) return;
      const status = await nativeGetPermissionStatus();
      setNativePerms(status);

      let loadedContacts = 0;
      let loadedLogs = 0;

      if (status?.contacts) {
        const deviceContacts = await nativeGetDeviceContacts();
        if (deviceContacts) {
          setContacts(deviceContacts);
          loadedContacts = deviceContacts.length;
        }
      }

      if (status?.callLog) {
        const deviceLogs = await nativeGetDeviceCallLog();
        if (deviceLogs) {
          setCallHistory(deviceLogs);
          loadedLogs = deviceLogs.length;
        }
      }

      if (status?.readPhoneState) {
        const deviceSims = await nativeGetSimCards();
        if (deviceSims && deviceSims.length > 0) {
          setSimAccounts(deviceSims);
        }
      }

      if (!silent && status && (status.contacts || status.callLog)) {
        pushToast(
          `Synced ${loadedContacts} contacts & ${loadedLogs} call records from phone.`,
          'success'
        );
      }
    },
    [pushToast]
  );

  const handleRequestNativePermissions = useCallback(async () => {
    const status = await nativeRequestPermissions();
    setNativePerms(status);
    await refreshNativeData(false);
  }, [refreshNativeData]);

  // Bootstrap real Android device data when running inside the APK
  useEffect(() => {
    if (!isNativeAndroid()) return;
    setNativeApp(true);

    if (!nativeBootstrappedRef.current) {
      nativeBootstrappedRef.current = true;
      void (async () => {
        const info = await nativeGetDeviceInfo();
        if (info) setDeviceInfo(info);
        const defTone = await nativeGetDefaultRingtoneInfo();
        if (defTone?.title) {
          setSettings((prev) =>
            prev.customRingtoneUri
              ? prev
              : { ...prev, customRingtoneName: defTone.title }
          );
        }
        const launchNum = await nativeGetLaunchNumber();
        if (launchNum) {
          setDialNumber(launchNum);
          setActiveView('dialer');
        }
        const initialStatus = await nativeGetPermissionStatus();
        setNativePerms(initialStatus);
        if (
          initialStatus &&
          (!initialStatus.contacts ||
            !initialStatus.callLog ||
            !initialStatus.phone ||
            !initialStatus.sms ||
            !initialStatus.microphone ||
            !initialStatus.notifications)
        ) {
          const requested = await nativeRequestPermissions();
          setNativePerms(requested);
        }
        await refreshNativeData(true);
        // Immediately verify real SIP server status instead of keeping stale cached status
        const currentSips = sipAccountsRef.current;
        for (const acc of currentSips) {
          if (!acc.enabled) continue;
          const res = await nativeCheckSipServer({
            host: acc.serverProxy || acc.domain,
            port: acc.port,
            transport: acc.transport,
            domain: acc.domain,
            username: acc.username,
          });
          if (!res) continue;
          setSipAccounts((prev) =>
            prev.map((a) =>
              a.id === acc.id
                ? {
                    ...a,
                    status: res.status,
                    latencyMs: res.latencyMs ?? null,
                    lastRegisteredAt: res.reachable ? new Date().toISOString() : a.lastRegisteredAt,
                    lastError: res.reachable ? null : res.error || 'Server Down',
                  }
                : a
            )
          );
        }
      })();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshNativeData(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshNativeData]);

  // Keep phone notification shade / shutter updated with live SIP online & down status
  useEffect(() => {
    if (!nativeApp) return;
    void nativeUpdateSipStatusNotification(
      sipAccounts.map((acc) => ({
        name: acc.name,
        enabled: acc.enabled,
        status: acc.status,
        callMode: acc.callMode ?? 'both',
        latencyMs: acc.latencyMs ?? null,
        error: acc.lastError ?? null,
      }))
    );
  }, [nativeApp, sipAccounts, nativePerms?.notifications]);

  // Poll real live SIP engine runtime diagnostics while app is visible (never overwrite real REGISTER state with OPTIONS probes)
  useEffect(() => {
    if (!nativeApp) return;
    void refreshSipRuntimeStatus();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSipRuntimeStatus();
      }
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshSipRuntimeStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [nativeApp, refreshSipRuntimeStatus]);

  // Keyboard cleanup
  useEffect(() => {
    return () => {
      stopIncomingRingtone();
      sipTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);
    };
  }, []);

  const getAccountMeta = useCallback(
    (accountId: string) => {
      const sim = simAccounts.find((s) => s.id === accountId);
      if (sim) return { id: sim.id, label: sim.label, kind: 'sim' as const, carrier: sim.carrier };
      const sip = sipAccounts.find((s) => s.id === accountId);
      if (sip) return { id: sip.id, label: sip.shortLabel, kind: 'sip' as const, carrier: sip.domain };
      return { id: 'sim-1', label: 'SIM 1', kind: 'sim' as const, carrier: 'Grameenphone' };
    },
    [simAccounts, sipAccounts]
  );

  const appendCallRecord = useCallback(
    (call: ActiveCall, type: CallRecord['type'], durationSec: number) => {
      const meta = getAccountMeta(call.accountId);
      const ringDurationSec = Math.max(
        1,
        Math.round(((call.startedAt ?? Date.now()) - call.ringStartedAt) / 1000)
      );
      const rec: CallRecord = {
        id: generateId('call'),
        contactId: call.contactId,
        callerName: call.callerName,
        phoneNumber: call.phoneNumber,
        type,
        timestamp: new Date().toISOString(),
        durationSec,
        ringDurationSec,
        accountId: call.accountId,
        accountLabel: call.accountLabel,
        accountKind: call.accountKind,
        carrierName: meta.carrier,
        failoverNote:
          call.failoverPath && call.failoverPath.length > 1
            ? `Failover: ${call.failoverPath.join(' → ')}`
            : undefined,
      };
      setCallHistory((prev) => [rec, ...prev]);
    },
    [getAccountMeta]
  );

  const resolveSipFailover = useCallback(
    (overrideFailedId?: string, direction: 'incoming' | 'outgoing' = 'incoming') => {
      const orderedIds = Array.from(
        new Set(
          routingRules.autoFailover
            ? [
                routingRules.primarySipId,
                routingRules.secondarySipId,
                routingRules.backupSipId,
              ]
            : [routingRules.primarySipId]
        )
      );
      const path: string[] = [];
      for (const id of orderedIds) {
        const acc = sipAccounts.find((a) => a.id === id);
        if (!acc) continue;
        path.push(acc.shortLabel);
        const modeOk =
          direction === 'outgoing'
            ? acc.callMode !== 'incoming_only'
            : acc.callMode !== 'outgoing_only';
        const isOnline =
          id !== overrideFailedId &&
          acc.enabled &&
          acc.status === 'registered' &&
          modeOk;
        if (isOnline) {
          return { account: acc, path };
        }
      }
      return { account: null, path };
    },
    [routingRules, sipAccounts]
  );

  // Calling handlers
  const handlePlaceCall = useCallback(
    (number: string, accountId: string, contact?: Contact) => {
      const clean = number.trim();
      if (!clean) return;
      const meta = getAccountMeta(accountId);
      const sipAcc = sipAccounts.find((s) => s.id === accountId);

      // Enforce callMode on SIP outgoing calls
      if (sipAcc && sipAcc.callMode === 'incoming_only') {
        pushToast(`${sipAcc.name} is set to Receive Only.`, 'warning');
        return;
      }

      // If no default calling account is set (or explicitly 'none'), ask user to pick any SIM or SIP
      if (accountId === 'none' || !accountId) {
        setRememberDefaultAccountGlobal(false);
        setPendingAccountCall({ number: clean, contact });
        return;
      }

      // If caller tapped a SIM call while "Ask every time" is active
      if (
        !sipAcc &&
        accountId === 'ask' &&
        settings.defaultSimId === 'ask' &&
        simAccounts.filter((s) => s.enabled).length > 1
      ) {
        setRememberDefaultSimGlobal(false);
        setPendingSimCall({ number: clean, contact });
        return;
      }

      // On Android APK, place REAL cellular calls when using SIM 1 / SIM 2
      if (isNativeAndroid() && !sipAcc) {
        const simMatch = simAccounts.find((s) => s.id === accountId);
        const simSlot = simMatch?.slot ?? 1;
        void nativePlaceCall(clean, simSlot).then((placed) => {
          if (placed) {
            pushToast(`Calling ${clean} via ${meta.label}...`, 'info');
          } else {
            pushToast('Could not start call. Please allow Phone permission.', 'error');
          }
        });
        return;
      }

      let finalAccount = meta;
      let failoverPath: string[] | undefined;

      if (sipAcc) {
        if (sipAcc.status !== 'registered' && routingRules.autoFailover) {
          const fallback = resolveSipFailover(sipAcc.id, 'outgoing');
          if (fallback.account) {
            finalAccount = {
              id: fallback.account.id,
              label: fallback.account.shortLabel,
              kind: 'sip',
              carrier: fallback.account.domain,
            };
            failoverPath = [sipAcc.shortLabel, fallback.account.shortLabel];
            pushToast(
              `${sipAcc.shortLabel} unavailable. Routing via ${fallback.account.shortLabel}.`,
              'warning'
            );
          }
        }

        // On Android APK, place call DIRECTLY via ProDialer's built-in SIP/RTP engine!
        if (isNativeAndroid()) {
          const activeSip = sipAccounts.find((s) => s.id === finalAccount.id) ?? sipAcc;
          void nativePlaceSipCall({
            accountId: activeSip.id,
            name: activeSip.name,
            shortLabel: activeSip.shortLabel,
            number: clean,
            host: activeSip.serverProxy || activeSip.domain,
            domain: activeSip.domain || activeSip.serverProxy,
            port: activeSip.port || 5060,
            transport: activeSip.transport || 'UDP',
            username: activeSip.username,
            authUsername: activeSip.authUsername || activeSip.username,
            password: activeSip.password,
            callMode: activeSip.callMode || 'both',
            stunServer: activeSip.stunServer || '',
            turnServer: activeSip.turnServer || '',
            turnUsername: activeSip.turnUsername || '',
            turnPassword: activeSip.turnPassword || '',
          }).then((res) => {
            if (res.launched) {
              pushToast(
                settings.language === 'bn'
                  ? `${activeSip.name} দিয়ে ${clean} নম্বরে কল যাচ্ছে...`
                  : `Calling ${clean} via ${activeSip.name}...`,
                'info'
              );
            } else if (res.error) {
              pushToast(res.error, 'error');
            } else {
              setSipUnavailablePrompt({
                number: clean,
                sipName: activeSip.name,
                contact,
              });
            }
          });
          return;
        } else if (sipAcc.status !== 'registered') {
          pushToast(
            `${sipAcc.name} server not verified yet (${sipAcc.lastError || 'Offline'}).`,
            'warning'
          );
        }
      }

      const matched =
        contact ??
        contacts.find((c) => normalizePhone(c.phone) === normalizePhone(clean));

      const call: ActiveCall = {
        id: generateId('act'),
        direction: 'outgoing',
        phase: 'connecting',
        callerName: matched?.name ?? 'Unknown Number',
        phoneNumber: clean,
        contactId: matched?.id,
        accountId: finalAccount.id,
        accountLabel: finalAccount.label,
        accountKind: finalAccount.kind,
        failoverPath,
        ringStartedAt: Date.now(),
        startedAt: null,
        muted: false,
        speaker: false,
        hold: false,
        bluetooth: false,
        recording: false,
      };
      setActiveCall(call);

      if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);
      callConnectTimerRef.current = window.setTimeout(() => {
        setActiveCall((prev) =>
          prev && prev.id === call.id
            ? { ...prev, phase: 'active', startedAt: Date.now() }
            : prev
        );
      }, 1600);
    },
    [contacts, getAccountMeta, pushToast, resolveSipFailover, routingRules.autoFailover, settings.defaultSimId, settings.language, simAccounts, sipAccounts]
  );

  const handleSimulateIncoming = useCallback(
    (forcedAccountId?: string, failoverPath?: string[]) => {
      const candidate =
        contacts[Math.floor(Math.random() * Math.min(4, contacts.length))] ??
        contacts[0];
      const phone = candidate?.phone ?? '+880 1812-345678';
      const isBlocked = blockedNumbers.some(
        (b) => normalizePhone(b.number) === normalizePhone(phone)
      );
      if (isBlocked) {
        pushToast(`Blocked incoming call from ${phone}`, 'warning');
        return;
      }
      const meta = getAccountMeta(forcedAccountId ?? selectedAccountId);
      const call: ActiveCall = {
        id: generateId('inc'),
        direction: 'incoming',
        phase: 'ringing',
        callerName: candidate?.name ?? 'Nusrat Jahan',
        phoneNumber: phone,
        contactId: candidate?.id,
        accountId: meta.id,
        accountLabel: meta.label,
        accountKind: meta.kind,
        failoverPath,
        ringStartedAt: Date.now(),
        startedAt: null,
        muted: false,
        speaker: false,
        hold: false,
        bluetooth: false,
        recording: false,
      };
      setActiveCall(call);
      if (isNativeAndroid() && settings.ringtone === 'system') {
        void nativePlayRingtone(settings.customRingtoneUri || '', true, 0);
      } else {
        startIncomingRingtone(settings.ringtone);
      }
    },
    [
      blockedNumbers,
      contacts,
      getAccountMeta,
      pushToast,
      selectedAccountId,
      settings.customRingtoneUri,
      settings.ringtone,
    ]
  );

  // Sync real Android Telecom & built-in SIP calls into ActiveCallOverlay
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const savedEndedCallIds = new Set<string>();
    const applyNativeEvent = (ev: NativeCallStateEvent) => {
      if (!ev || !ev.active || ev.phase === 'ended') {
        if (ev?.error) {
          pushToast(ev.error, 'error');
        }
        // Persist ended built-in SIP calls with final RTP TX/RX & audio diagnostics
        if (
          ev?.accountKind === 'sip' &&
          ev.callId &&
          !savedEndedCallIds.has(ev.callId)
        ) {
          savedEndedCallIds.add(ev.callId);
          const num = ev.number?.trim() || '';
          const matched = num
            ? contactsRef.current.find((c) => phonesMatchExact(c.phone, num))
            : undefined;
          const startedAt = ev.startedAt && ev.startedAt > 0 ? ev.startedAt : 0;
          const durationSec = startedAt > 0 ? Math.max(1, Math.floor((Date.now() - startedAt) / 1000)) : 0;
          const ringDurationSec =
            ev.ringStartedAt && ev.ringStartedAt > 0
              ? Math.max(1, Math.round(((startedAt || Date.now()) - ev.ringStartedAt) / 1000))
              : undefined;
          const recType: CallRecord['type'] =
            ev.direction === 'incoming'
              ? durationSec > 0
                ? 'incoming'
                : 'missed'
              : 'outgoing';
          const sipRec: CallRecord = {
            id: `sip-${ev.callId}`,
            contactId: matched?.id,
            callerName: matched?.name || ev.displayName?.trim() || (num ? 'Unknown Number' : 'SIP Call'),
            phoneNumber: num || 'SIP Call',
            type: recType,
            timestamp: new Date().toISOString(),
            durationSec,
            ringDurationSec,
            accountId: ev.accountId || 'sip-1',
            accountLabel: ev.accountLabel || 'SIP',
            accountKind: 'sip',
            rtpTxPackets: typeof ev.txPackets === 'number' ? ev.txPackets : undefined,
            rtpRxPackets: typeof ev.rxPackets === 'number' ? ev.rxPackets : undefined,
            audioState: ev.audioState,
            audioCodec: ev.codec || undefined,
            natMode: ev.natMode || undefined,
            algDetected: Boolean(ev.algDetected),
            audioFailureReason: ev.failureReason || ev.error || undefined,
            audioRoute: ev.audioRoute || undefined,
            rtpRemoteEndpoint: ev.rtpRemoteEndpoint || undefined,
          };
          setCallHistory((prev) =>
            prev.some((r) => r.id === sipRec.id) ? prev : [sipRec, ...prev]
          );
        }
        setActiveCall((prev) => (prev?.isNativeCall ? null : prev));
        return;
      }
      const num = ev.number?.trim() || '';
      const matched = num
        ? contactsRef.current.find((c) => phonesMatchExact(c.phone, num))
        : undefined;
      const callerName = matched?.name || ev.displayName?.trim() || (num ? 'Unknown Number' : 'Phone Call');
      const kind = ev.accountKind === 'sip' ? 'sip' : 'sim';
      setActiveCall((prev) => ({
        id: ev.callId || prev?.id || generateId('nat'),
        direction: ev.direction === 'outgoing' ? 'outgoing' : 'incoming',
        phase:
          ev.phase === 'ringing' || ev.phase === 'active' || ev.phase === 'connecting'
            ? ev.phase
            : 'connecting',
        callerName,
        phoneNumber: num || prev?.phoneNumber || 'Private Number',
        contactId: matched?.id,
        accountId: ev.accountId || (kind === 'sip' ? 'sip-1' : 'sim-1'),
        accountLabel: ev.accountLabel || (kind === 'sip' ? 'SIP Call' : 'SIM Call'),
        accountKind: kind,
        ringStartedAt: ev.ringStartedAt || prev?.ringStartedAt || Date.now(),
        startedAt: ev.startedAt && ev.startedAt > 0 ? ev.startedAt : ev.phase === 'active' ? prev?.startedAt || Date.now() : null,
        muted: Boolean(ev.muted),
        speaker: Boolean(ev.speaker),
        hold: Boolean(ev.hold),
        bluetooth: Boolean(ev.bluetooth),
        bluetoothAvailable: Boolean(ev.bluetoothAvailable),
        recording: false,
        isNativeCall: true,
        rtpTxPackets: kind === 'sip' && typeof ev.txPackets === 'number' ? ev.txPackets : undefined,
        rtpRxPackets: kind === 'sip' && typeof ev.rxPackets === 'number' ? ev.rxPackets : undefined,
        audioState: kind === 'sip' ? ev.audioState : undefined,
        audioCodec: kind === 'sip' ? ev.codec || undefined : undefined,
        natMode: kind === 'sip' ? ev.natMode || undefined : undefined,
        algDetected: kind === 'sip' ? Boolean(ev.algDetected) : undefined,
        audioFailureReason: kind === 'sip' ? ev.failureReason || undefined : undefined,
        audioRoute: kind === 'sip' ? ev.audioRoute || undefined : undefined,
        rtpLocalEndpoint: kind === 'sip' ? ev.rtpLocalEndpoint || undefined : undefined,
        rtpRemoteEndpoint: kind === 'sip' ? ev.rtpRemoteEndpoint || undefined : undefined,
        micReady: kind === 'sip' ? ev.micReady : undefined,
        speakerReady: kind === 'sip' ? ev.speakerReady : undefined,
      }));
    };

    const unsubscribe = subscribeNativeCallState(applyNativeEvent);
    void nativeGetActiveCall().then((snap) => {
      if (snap && snap.active) {
        applyNativeEvent(snap);
      }
    });
    return unsubscribe;
  }, []);

  const handleAnswerCall = () => {
    stopIncomingRingtone();
    void nativeStopRingtone();
    if (activeCall?.isNativeCall) {
      void nativeAnswerCall();
      return;
    }
    setActiveCall((prev) =>
      prev ? { ...prev, phase: 'active', startedAt: Date.now() } : null
    );
  };

  const handleRejectCall = () => {
    stopIncomingRingtone();
    void nativeStopRingtone();
    if (activeCall?.isNativeCall) {
      void nativeRejectCall();
      return;
    }
    if (activeCall) {
      appendCallRecord(activeCall, 'rejected', 0);
      pushToast(`Rejected call from ${activeCall.callerName}`, 'info');
    }
    setActiveCall(null);
  };

  const handleHangupCall = () => {
    stopIncomingRingtone();
    void nativeStopRingtone();
    if (callConnectTimerRef.current) {
      window.clearTimeout(callConnectTimerRef.current);
      callConnectTimerRef.current = null;
    }
    if (activeCall?.isNativeCall) {
      void nativeHangupCall();
      return;
    }
    if (activeCall) {
      const duration = activeCall.startedAt
        ? Math.max(1, Math.floor((Date.now() - activeCall.startedAt) / 1000))
        : 0;
      const type = activeCall.direction === 'incoming' ? 'incoming' : 'outgoing';
      appendCallRecord(activeCall, type, duration);
    }
    setActiveCall(null);
  };

  // Contacts CRUD
  const handleAddContact = (
    data: Omit<Contact, 'id' | 'createdAt' | 'syncedFromDevice'>
  ) => {
    const newContact: Contact = {
      ...data,
      id: generateId('cnt'),
      syncedFromDevice: false,
      createdAt: new Date().toISOString(),
    };
    setContacts((prev) => [newContact, ...prev]);

    if (isNativeAndroid()) {
      void nativeAddDeviceContact({
        name: newContact.name,
        phone: newContact.phone,
        email: newContact.email,
        company: newContact.company,
      }).then((saved) => {
        if (saved) {
          pushToast(`Saved ${newContact.name} to phone contacts`, 'success');
          void refreshNativeData(true);
        } else {
          pushToast(`Saved ${newContact.name} locally in app`, 'warning');
        }
      });
      return;
    }

    pushToast(`Saved ${newContact.name}`, 'success');
  };

  const handleUpdateContact = (updated: Contact) => {
    setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    pushToast(`Updated ${updated.name}`, 'success');
  };

  const handleDeleteContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    pushToast('Contact deleted', 'info');
  };

  const handleToggleFavorite = (id: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c))
    );
  };

  const handleSyncContacts = () => {
    if (isNativeAndroid()) {
      void handleRequestNativePermissions();
      return;
    }
    setContacts((prev) => prev.map((c) => ({ ...c, syncedFromDevice: true })));
    pushToast(`Synced ${contacts.length} contacts from device directory.`, 'success');
  };

  const handleQuickAddContact = (phone: string) => {
    setPendingPhoneForNewContact(phone);
    setActiveView('contacts');
  };

  // SMS handlers
  const handleOpenSms = (phone: string, contact?: Contact) => {
    const normalized = normalizePhone(phone);
    const existing = smsThreads.find(
      (th) => normalizePhone(th.phoneNumber) === normalized
    );
    if (existing) {
      setActiveThreadId(existing.id);
      setSmsThreads((prev) =>
        prev.map((th) => (th.id === existing.id ? { ...th, unreadCount: 0 } : th))
      );
    } else if (phone.trim()) {
      const created: SmsThread = {
        id: generateId('thr'),
        contactId: contact?.id,
        contactName: contact?.name ?? phone.trim(),
        phoneNumber: phone.trim(),
        unreadCount: 0,
        lastMessageAt: new Date().toISOString(),
        messages: [],
      };
      setSmsThreads((prev) => [created, ...prev]);
      setActiveThreadId(created.id);
    }
    setActiveView('sms');
  };

  const handleSendMessage = (threadId: string, body: string, accountId: string) => {
    const meta = getAccountMeta(accountId);
    const thread = smsThreads.find((th) => th.id === threadId);
    const ts = new Date().toISOString();
    setSmsThreads((prev) =>
      prev.map((th) =>
        th.id === threadId
          ? {
              ...th,
              lastMessageAt: ts,
              messages: [
                ...th.messages,
                {
                  id: generateId('msg'),
                  threadId,
                  direction: 'outgoing',
                  body,
                  timestamp: ts,
                  accountId: meta.id,
                  accountLabel: meta.label,
                  status: 'sent',
                },
              ],
            }
          : th
      )
    );

    if (isNativeAndroid() && thread && meta.kind === 'sim') {
      const simMatch = simAccounts.find((s) => s.id === meta.id);
      void nativeSendSms(thread.phoneNumber, body, simMatch?.slot ?? 1).then((res) => {
        if (res.sent && res.mode === 'direct') {
          pushToast(`SMS sent via ${meta.label}`, 'success');
        } else if (!res.sent) {
          pushToast('Could not send SMS. Check SMS permission.', 'error');
        }
      });
    }
  };

  const handleStartNewThread = (phone: string, body: string, accountId: string) => {
    const normalized = normalizePhone(phone);
    const matched = contacts.find((c) => normalizePhone(c.phone) === normalized);
    const existing = smsThreads.find(
      (th) => normalizePhone(th.phoneNumber) === normalized
    );
    if (existing) {
      handleSendMessage(existing.id, body, accountId);
      setActiveThreadId(existing.id);
      return;
    }
    const meta = getAccountMeta(accountId);
    const ts = new Date().toISOString();
    const id = generateId('thr');
    const created: SmsThread = {
      id,
      contactId: matched?.id,
      contactName: matched?.name ?? phone,
      phoneNumber: phone,
      unreadCount: 0,
      lastMessageAt: ts,
      messages: [
        {
          id: generateId('msg'),
          threadId: id,
          direction: 'outgoing',
          body,
          timestamp: ts,
          accountId: meta.id,
          accountLabel: meta.label,
          status: 'sent',
        },
      ],
    };
    setSmsThreads((prev) => [created, ...prev]);
    setActiveThreadId(id);

    if (isNativeAndroid() && meta.kind === 'sim') {
      const simMatch = simAccounts.find((s) => s.id === meta.id);
      void nativeSendSms(phone, body, simMatch?.slot ?? 1).then((res) => {
        if (res.sent && res.mode === 'direct') {
          pushToast(`SMS sent via ${meta.label}`, 'success');
        } else if (!res.sent) {
          pushToast('Could not send SMS. Check SMS permission.', 'error');
        }
      });
    }
  };

  const handleSimulateReply = (threadId: string) => {
    const replies = [
      'Received! I will call you back shortly on SIP 1.',
      'Thanks for the update. Line quality looks clear on my side.',
      'Got it, talk soon.',
    ];
    const body = replies[Math.floor(Math.random() * replies.length)];
    const ts = new Date().toISOString();
    setSmsThreads((prev) =>
      prev.map((th) =>
        th.id === threadId
          ? {
              ...th,
              lastMessageAt: ts,
              unreadCount: activeView === 'sms' && activeThreadId === threadId ? 0 : th.unreadCount + 1,
              messages: [
                ...th.messages,
                {
                  id: generateId('msg'),
                  threadId,
                  direction: 'incoming',
                  body,
                  timestamp: ts,
                  accountId: 'sim-1',
                  accountLabel: 'SIM 1',
                  status: 'received',
                },
              ],
            }
          : th
      )
    );
    pushToast('New incoming SMS received', 'info');
  };

  // SIP Account handlers with unique session lock guard
  const handleAddSip = (
    data: Omit<SipAccount, 'id' | 'shortLabel' | 'status' | 'sessionId' | 'lastRegisteredAt' | 'lastError'>
  ) => {
    const nextIdx = sipAccounts.length + 1;
    const newAcc: SipAccount = {
      ...data,
      id: generateId('sip'),
      shortLabel: `SIP ${nextIdx}`,
      status: 'unregistered',
      sessionId: null,
      lastRegisteredAt: null,
      lastError: null,
    };
    setSipAccounts((prev) => [...prev, newAcc]);
    pushToast(`Added ${newAcc.name}`, 'success');
  };

  const handleUpdateSip = (updated: SipAccount) => {
    setSipAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    pushToast(`Updated ${updated.name}`, 'success');
  };

  const handleDeleteSip = (id: string) => {
    setSipAccounts((prev) => prev.filter((a) => a.id !== id));
    setSettings((prev) => ({
      ...prev,
      defaultAccountId: prev.defaultAccountId === id ? 'none' : prev.defaultAccountId,
      defaultSipId: prev.defaultSipId === id ? '' : prev.defaultSipId,
    }));
    pushToast('SIP account removed', 'info');
  };

  const handleRegisterSip = useCallback(
    (id: string) => {
      const target = sipAccountsRef.current.find((a) => a.id === id);
      if (!target || !target.enabled) return;

      const sessionId = createSessionId(target.id);
      setSipAccounts((prev) =>
        prev.map((a) =>
          a.id === id
            ? { ...a, status: 'connecting', sessionId, lastError: null }
            : a
        )
      );

      if (isNativeAndroid()) {
        void nativeCheckSipServer({
          host: target.serverProxy || target.domain,
          port: target.port,
          transport: target.transport,
          domain: target.domain,
          username: target.username,
        }).then((res) => {
          if (!res) {
            setSipAccounts((prev) =>
              prev.map((a) =>
                a.id === id
                  ? { ...a, status: 'failed', latencyMs: null, lastError: 'Server check failed' }
                  : a
              )
            );
            return;
          }
          setSipAccounts((prev) =>
            prev.map((a) =>
              a.id === id
                ? {
                    ...a,
                    status: res.status,
                    latencyMs: res.latencyMs ?? null,
                    lastRegisteredAt: res.reachable
                      ? new Date().toISOString()
                      : a.lastRegisteredAt,
                    lastError: res.reachable ? null : res.error || 'Server Down',
                  }
                : a
            )
          );
          if (res.reachable) {
            pushToast(
              `${target.name} online (${res.latencyMs ?? 0}ms)`,
              'success'
            );
          } else {
            pushToast(
              `${target.name}: ${res.error || 'Server Down'}`,
              'error'
            );
          }
        });
        return;
      }

      // On browser preview, raw UDP/TCP/TLS SIP sockets aren't available
      const t1 = window.setTimeout(() => {
        setSipAccounts((prev) =>
          prev.map((a) =>
            a.id === id
              ? {
                  ...a,
                  status: 'unregistered',
                  latencyMs: null,
                  lastError: 'Live SIP check runs in Android APK',
                }
              : a
          )
        );
        pushToast('Live SIP server check works inside the Android APK.', 'warning');
      }, 400);
      sipTimersRef.current.push(t1);
    },
    [pushToast]
  );

  const handleCheckAllSips = useCallback(() => {
    const enabled = sipAccountsRef.current.filter((a) => a.enabled);
    if (enabled.length === 0) {
      pushToast('No enabled SIP accounts to check.', 'info');
      return;
    }
    enabled.forEach((acc) => {
      handleRegisterSip(acc.id);
    });
  }, [handleRegisterSip, pushToast]);

  const handleUnregisterSip = (id: string) => {
    setSipAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: 'unregistered', sessionId: null, latencyMs: null, lastError: null }
          : a
      )
    );
    pushToast('SIP account disconnected', 'info');
  };

  const handleMarkSipFailed = (id: string) => {
    setSipAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: 'failed', sessionId: null, lastError: 'Connection timed out' }
          : a
      )
    );
    pushToast('Simulated connection drop. Ready to test failover.', 'warning');
  };

  const handleToggleEnableSip = (id: string) => {
    setSipAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              enabled: !a.enabled,
              status: a.enabled ? 'unregistered' : a.status,
              sessionId: a.enabled ? null : a.sessionId,
            }
          : a
      )
    );
  };

  const handleTestFailover = () => {
    const primary = sipAccounts.find((a) => a.id === routingRules.primarySipId);
    if (primary) {
      setSipAccounts((prev) =>
        prev.map((a) =>
          a.id === primary.id
            ? { ...a, status: 'failed', sessionId: null, lastError: 'Simulated outage' }
            : a
        )
      );
    }
    const result = resolveSipFailover(routingRules.primarySipId);
    if (result.account) {
      pushToast(
        `Failover active: ${result.path.join(' → ')}. Incoming call routed to ${result.account.shortLabel}.`,
        'success'
      );
      handleSimulateIncoming(result.account.id, result.path);
    } else if (routingRules.forwardWhenOffline && routingRules.forwardNumber) {
      pushToast(
        `All SIP offline. Forwarding incoming call to ${routingRules.forwardNumber} via SIM 1.`,
        'warning'
      );
      handleSimulateIncoming('sim-1', [...result.path, 'SIM Forward']);
    } else {
      pushToast('No registered backup SIP account available.', 'error');
    }
  };

  // Backup / Restore / Reset
  const handleExportBackup = () => {
    const payload = {
      app: 'ProDialer',
      package: 'com.prodialer',
      exportedAt: new Date().toISOString(),
      contacts,
      callHistory,
      sipAccounts: sipAccounts.map((a) => ({ ...a, password: '***REDACTED***' })),
      routingRules,
      smsThreads,
      blockedNumbers,
      speedDial,
      emergencyContacts,
      callNotes,
      reminders,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prodialer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    appendSipLog('info', 'security', 'Exported standard JSON backup (SIP passwords redacted)');
    pushToast('Backup exported (SIP passwords redacted).', 'success');
  };

  const handleExportEncryptedBackup = async (passphrase: string) => {
    try {
      const payload = {
        app: 'ProDialer',
        package: 'com.prodialer',
        exportedAt: new Date().toISOString(),
        contacts,
        callHistory,
        sipAccounts,
        routingRules,
        smsThreads,
        blockedNumbers,
        speedDial,
        emergencyContacts,
        callNotes,
        reminders,
        settings,
      };
      const envelope = await encryptBackupPayload(payload, passphrase);
      const blob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `prodialer-encrypted-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      appendSipLog('success', 'security', 'Exported AES-256-GCM encrypted backup');
      pushToast(
        settings.language === 'bn'
          ? 'এনক্রিপ্টেড ব্যাকআপ এক্সপোর্ট হয়েছে।'
          : 'Encrypted backup exported (AES-256-GCM).',
        'success'
      );
    } catch {
      appendSipLog('error', 'security', 'Encrypted backup export failed');
      pushToast('Failed to encrypt backup.', 'error');
    }
  };

  const handleImportBackup = async (file: File, passphrase?: string) => {
    try {
      const text = await file.text();
      let rawParsed: unknown = JSON.parse(text);
      if (isEncryptedBackupEnvelope(rawParsed)) {
        if (!passphrase) {
          pushToast('Passphrase required to unlock encrypted backup.', 'warning');
          return;
        }
        rawParsed = await decryptBackupEnvelope(rawParsed, passphrase);
      }
      const parsed = rawParsed as Partial<PersistedState>;
      if (Array.isArray(parsed.contacts)) setContacts(parsed.contacts);
      if (Array.isArray(parsed.callHistory)) setCallHistory(parsed.callHistory);
      if (Array.isArray(parsed.sipAccounts) && parsed.sipAccounts.length > 0) {
        const hasRealPasswords = parsed.sipAccounts.every(
          (a) => a.password && a.password !== '***REDACTED***'
        );
        if (hasRealPasswords) setSipAccounts(parsed.sipAccounts);
      }
      if (parsed.routingRules) setRoutingRules({ ...INITIAL_ROUTING_RULES, ...parsed.routingRules });
      if (Array.isArray(parsed.smsThreads)) setSmsThreads(parsed.smsThreads);
      if (Array.isArray(parsed.blockedNumbers)) setBlockedNumbers(parsed.blockedNumbers);
      if (parsed.speedDial) setSpeedDial(parsed.speedDial);
      if (Array.isArray(parsed.emergencyContacts)) setEmergencyContacts(parsed.emergencyContacts);
      if (parsed.callNotes && typeof parsed.callNotes === 'object') setCallNotes(parsed.callNotes);
      if (Array.isArray(parsed.reminders)) setReminders(parsed.reminders);
      if (parsed.settings) setSettings({ ...INITIAL_SETTINGS, ...parsed.settings });
      appendSipLog('success', 'security', 'Backup restored successfully');
      pushToast('Backup restored successfully.', 'success');
    } catch {
      appendSipLog('error', 'security', 'Backup restore failed (invalid file or wrong passphrase)');
      pushToast('Invalid backup file or wrong passphrase.', 'error');
    }
  };

  const handleAddBlocked = (number: string, label?: string) => {
    const clean = number.trim();
    if (!clean) return;
    if (blockedNumbers.some((b) => normalizePhone(b.number) === normalizePhone(clean))) {
      pushToast('This number is already blocked.', 'info');
      return;
    }
    setBlockedNumbers((prev) => [
      { id: generateId('blk'), number: clean, label, addedAt: new Date().toISOString() },
      ...prev,
    ]);
    pushToast(`Blocked ${clean}`, 'warning');
  };

  const handleRemoveBlocked = (id: string) => {
    setBlockedNumbers((prev) => prev.filter((b) => b.id !== id));
    pushToast('Number unblocked', 'info');
  };

  const handleUpdateSpeedDial = (digit: string, contactId: string | null) => {
    setSpeedDial((prev) => {
      const next = { ...prev };
      if (!contactId) delete next[digit];
      else next[digit] = contactId;
      return next;
    });
  };

  const handleAddEmergency = (name: string, number: string, category: string) => {
    setEmergencyContacts((prev) => [
      ...prev,
      { id: generateId('pemg'), name, number, category },
    ]);
    pushToast(`Added emergency contact: ${name}`, 'success');
  };

  const handleRemoveEmergency = (id: string) => {
    setEmergencyContacts((prev) => prev.filter((e) => e.id !== id));
  };

  const handleExportContactsVcf = () => {
    const vcf = exportContactsAsVcf(contacts);
    const blob = new Blob([vcf], { type: 'text/vcard' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prodialer-contacts-${new Date().toISOString().slice(0, 10)}.vcf`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${contacts.length} contacts as VCF.`, 'success');
  };

  const handleImportContactsVcf = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseVcfContacts(text);
      if (parsed.length === 0) {
        pushToast('No valid vCard entries found.', 'warning');
        return;
      }
      const added: Contact[] = parsed.map((c) => ({
        id: generateId('cnt'),
        name: c.name,
        phone: c.phone,
        email: c.email,
        company: c.company,
        favorite: false,
        syncedFromDevice: false,
        createdAt: new Date().toISOString(),
      }));
      setContacts((prev) => [...added, ...prev]);
      pushToast(`Imported ${added.length} contact(s) from VCF.`, 'success');
    } catch {
      pushToast('Failed to read VCF file.', 'error');
    }
  };

  const handleResetAllData = () => {
    setContacts(INITIAL_CONTACTS);
    setCallHistory(INITIAL_CALL_HISTORY);
    setSipAccounts(INITIAL_SIP_ACCOUNTS);
    setRoutingRules(INITIAL_ROUTING_RULES);
    setSmsThreads(INITIAL_SMS_THREADS);
    setBlockedNumbers(INITIAL_BLOCKED_NUMBERS);
    setSpeedDial(INITIAL_SPEED_DIAL);
    setEmergencyContacts(INITIAL_EMERGENCY_CONTACTS);
    setSettings(INITIAL_SETTINGS);
    setSelectedAccountId('sim-1');
    setIsLocked(false);
    window.localStorage.removeItem(STORAGE_KEY);
    pushToast('Restored default ProDialer workspace data.', 'info');
  };

  const unreadSmsCount = smsThreads.reduce((acc, th) => acc + th.unreadCount, 0);
  const registeredSipCount = sipAccounts.filter((s) => s.status === 'registered').length;

  const allNativeReady = Boolean(
    nativePerms &&
      nativePerms.contacts &&
      nativePerms.callLog &&
      nativePerms.phone &&
      nativePerms.sms &&
      nativePerms.microphone &&
      nativePerms.notifications &&
      nativePerms.batteryUnrestricted &&
      nativePerms.overlayPopups &&
      autostartConfirmed
  );

  // Strictly block the Android APK until EVERY required permission + battery/background setup is granted
  const blockingGateOpen = nativeApp && !allNativeReady;
  const showPermissionGate =
    blockingGateOpen || (nativeApp && allNativeReady && !gateDismissedAfterReady) || showBatterySetup;

  const handleConfirmAutostart = () => {
    setAutostartConfirmed(true);
    try {
      window.localStorage.setItem(AUTOSTART_CONFIRMED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const switchTab = (tab: MainTab) => {
    setActiveView(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const mainNavItems: { id: MainTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: settings.language === 'bn' ? 'ড্যাশবোর্ড' : 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'history', label: t.tabs.history, icon: <Clock className="w-5 h-5" /> },
    { id: 'contacts', label: t.tabs.contacts, icon: <Users className="w-5 h-5" /> },
    { id: 'dialer', label: settings.language === 'bn' ? 'কিপ্যাড' : 'Keypad', icon: <Grid3x3 className="w-5 h-5" /> },
    { id: 'settings', label: t.tabs.settings, icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row text-[#0B1220] dark:text-white">
      {/* Desktop Frosted Glass Left Sidebar */}
      <aside className="pd-glass-nav hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r p-5 justify-between">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveView('dialer')}
            className="flex items-center gap-3 text-left w-full"
          >
            <img
              src="/pwa-192x192.png"
              alt="ProDialer"
              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#D8E2EE] dark:border-[#1E2E4A]"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#0B1526] dark:text-white whitespace-nowrap">
              ProDialer
            </span>
          </button>

          <nav className="space-y-1" aria-label="Primary navigation">
            {mainNavItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--pd-accent)] text-white'
                      : 'text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] hover:text-[#0B1526] dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A] space-y-1">
              <button
                type="button"
                onClick={() => setActiveView('sip')}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'sip'
                    ? 'bg-[var(--pd-accent)] text-white'
                    : 'text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] hover:text-[#0B1526] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Wifi className="w-5 h-5" />
                  {settings.language === 'bn' ? 'SIP কন্ট্রোল' : 'SIP Control'}
                </span>
                <span className="text-xs font-mono tabular-nums">
                  {registeredSipCount}/{sipAccounts.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('sms')}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'sms'
                    ? 'bg-[var(--pd-accent)] text-white'
                    : 'text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] hover:text-[#0B1526] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <MessageSquare className="w-5 h-5" />
                  {t.tabs.sms}
                </span>
                {unreadSmsCount > 0 && (
                  <span className="text-xs font-mono tabular-nums">
                    {unreadSmsCount}
                  </span>
                )}
              </button>

            </div>
          </nav>
        </div>

        {/* Bottom Summary, Install & Theme Quick Switch */}
        <div className="space-y-2.5 pt-4 border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <div className="text-xs text-[#52647D] dark:text-[#94A3B8] space-y-1 tabular-nums">
            <div>SIM 1 · SIM 2 Ready</div>
            <div>{registeredSipCount}/{sipAccounts.length} SIP Registered</div>
          </div>

          <PWAInstallButton variant="compact" />

          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
            className="w-full h-10 px-3 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {settings.theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" />
                {t.settings.lightMode} Mode
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                {t.settings.darkMode} Mode
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Glass Top Header (<= 52px) */}
      <header className="pd-glass-nav lg:hidden sticky top-0 z-30 h-[52px] px-4 border-b flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setActiveView('dialer')}
          className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-[#0B1526] dark:text-white whitespace-nowrap shrink-0"
        >
          <img
            src="/pwa-192x192.png"
            alt="ProDialer"
            className="w-7 h-7 rounded-lg object-cover border border-[#D8E2EE] dark:border-[#1E2E4A]"
          />
          <span>ProDialer</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('sms')}
            aria-label="Open messages"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
          >
            <MessageSquare className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
            aria-label="Toggle theme"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-5 h-5" />
            ) : (
              <Moon className="w-5 h-5" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 ${
          activeView === 'dialer'
            ? 'pt-2 pb-[78px] lg:py-7 lg:pb-10'
            : 'py-5 sm:py-7 pb-24 lg:pb-10'
        }`}
      >
        {nativeApp &&
          nativePerms &&
          (!nativePerms.contacts || !nativePerms.callLog || !nativePerms.phone) && (
            <div className="mb-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-950 dark:text-amber-100 space-y-0.5">
                <div className="font-bold">
                  {settings.language === 'bn'
                    ? 'ফোনের কন্টাক্ট ও কল হিস্ট্রি দেখতে অনুমতি দিন'
                    : 'Allow phone permissions to load your real contacts & call history'}
                </div>
                <div className="opacity-85">
                  {!nativePerms.contacts && 'Contacts · '}
                  {!nativePerms.callLog && 'Call Log · '}
                  {!nativePerms.phone && 'Phone / SIM'}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRequestNativePermissions()}
                  className="px-3.5 h-9 rounded-xl bg-[var(--pd-accent)] text-white text-xs font-semibold whitespace-nowrap"
                >
                  {settings.language === 'bn' ? 'অনুমতি দিন' : 'Allow Access'}
                </button>
                <button
                  type="button"
                  onClick={() => void nativeOpenAppSettings()}
                  className="px-3.5 h-9 rounded-xl border border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-semibold whitespace-nowrap"
                >
                  {settings.language === 'bn' ? 'সেটিংস খুলুন' : 'App Settings'}
                </button>
              </div>
            </div>
          )}

        {activeView === 'dashboard' && (
          <DashboardView
            lang={settings.language}
            isNativeApp={nativeApp}
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            sipRuntimeStatus={sipRuntimeStatus}
            callHistory={callHistory}
            reminders={reminders}
            networkSnapshot={networkSnapshot}
            networkEvents={networkEvents}
            onOpenDialer={() => switchTab('dialer')}
            onOpenHistory={() => switchTab('history')}
            onOpenSipCenter={() => switchTab('sip')}
            onOpenSettings={() => switchTab('settings')}
            onPlaceCall={handlePlaceCall}
            onRefreshNetwork={() => void refreshNetworkSnapshot()}
            onForceReconnectSip={
              nativeApp
                ? async () => {
                    const ok = await nativeForceReconnectSip();
                    appendSipLog(
                      ok ? 'info' : 'error',
                      'sip',
                      ok ? 'Manual reconnect triggered from Dashboard' : 'Manual reconnect failed'
                    );
                    await refreshSipRuntimeStatus();
                  }
                : undefined
            }
            onToggleReminderDone={(id) =>
              setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, done: !r.done } : r)))
            }
            onDeleteReminder={(id) =>
              setReminders((prev) => prev.filter((r) => r.id !== id))
            }
          />
        )}

        {activeView === 'dialer' && (
          <DialerView
            t={t}
            lang={settings.language}
            dialNumber={dialNumber}
            onDialNumberChange={setDialNumber}
            selectedAccountId={selectedAccountId}
            onSelectAccount={setSelectedAccountId}
            defaultSimId={settings.defaultSimId}
            onUpdateDefaultSim={(value) =>
              setSettings((prev) => ({ ...prev, defaultSimId: value }))
            }
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            defaultSipId={settings.defaultSipId}
            contacts={contacts}
            callHistory={callHistory}
            speedDial={speedDial}
            callingCountryCode={settings.callingCountryCode}
            onUpdateCountry={(code, name) =>
              setSettings((prev) => ({
                ...prev,
                callingCountryCode: code,
                callingCountryName: name,
              }))
            }
            voicemailNumber={settings.voicemailNumber}
            vibrateOnKeypress={settings.vibrateOnKeypress}
            dtmfEnabled={settings.dtmfTones}
            onPlaceCall={handlePlaceCall}
            onSimulateIncoming={() => handleSimulateIncoming()}
            onOpenSms={handleOpenSms}
            onQuickAddContact={handleQuickAddContact}
            onOpenSipSettings={() => setActiveView('settings')}
            onNotify={pushToast}
          />
        )}

        {activeView === 'contacts' && (
          <ContactsView
            t={t}
            contacts={contacts}
            callHistory={callHistory}
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            pendingPhoneForNewContact={pendingPhoneForNewContact}
            onConsumePendingPhone={() => setPendingPhoneForNewContact(null)}
            onAddContact={handleAddContact}
            onUpdateContact={handleUpdateContact}
            onDeleteContact={handleDeleteContact}
            onToggleFavorite={handleToggleFavorite}
            onSyncContacts={handleSyncContacts}
            onPlaceCall={handlePlaceCall}
            onOpenSms={handleOpenSms}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            t={t}
            lang={settings.language}
            callHistory={callHistory}
            contacts={contacts}
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            defaultSimId={settings.defaultSimId}
            defaultSipId={settings.defaultSipId}
            onPlaceCall={handlePlaceCall}
            onOpenSms={handleOpenSms}
            onQuickAddContact={handleQuickAddContact}
            onBlockNumber={handleAddBlocked}
            onDeleteRecord={(id) =>
              setCallHistory((prev) => prev.filter((r) => r.id !== id))
            }
            onClearHistory={() => {
              setCallHistory([]);
              pushToast('Call history cleared.', 'info');
            }}
            onRefreshHistory={nativeApp ? () => void handleRequestNativePermissions() : undefined}
            onOpenSipSettings={() => setActiveView('settings')}
            callNotes={callNotes}
            onSaveCallNote={(recordId, note) => {
              setCallNotes((prev) => {
                const next = { ...prev };
                if (!note) delete next[recordId];
                else next[recordId] = note;
                return next;
              });
              pushToast(
                settings.language === 'bn' ? 'কল নোট সংরক্ষিত হয়েছে।' : 'Call note saved.',
                'success'
              );
            }}
            onAddReminder={(phoneNumber, callerName, note, dueAt) => {
              setReminders((prev) => [
                {
                  id: generateId('rem'),
                  phoneNumber,
                  callerName,
                  note,
                  dueAt,
                  done: false,
                  createdAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              pushToast(
                settings.language === 'bn' ? 'কল রিমাইন্ডার যোগ হয়েছে।' : 'Call reminder added.',
                'success'
              );
            }}
          />
        )}

        {activeView === 'sip' && (
          <SipView
            t={t}
            lang={settings.language}
            sipAccounts={sipAccounts}
            routingRules={routingRules}
            networkSnapshot={networkSnapshot}
            networkEvents={networkEvents}
            sipLogs={sipLogs}
            redactSensitiveLogs={settings.redactSensitiveLogs}
            onAddSip={handleAddSip}
            onUpdateSip={handleUpdateSip}
            onDeleteSip={handleDeleteSip}
            onToggleEnableSip={handleToggleEnableSip}
            onRegisterSip={handleRegisterSip}
            onUnregisterSip={handleUnregisterSip}
            onMarkSipFailed={handleMarkSipFailed}
            onUpdateRouting={setRoutingRules}
            onTestFailover={handleTestFailover}
            onTestIncomingCall={(accountId) => {
              const acc = sipAccounts.find((a) => a.id === accountId);
              appendSipLog('info', 'sip', 'Triggered incoming call ring test', acc?.name);
              handleSimulateIncoming(accountId);
            }}
            onTestOutgoingCall={(accountId) => {
              const acc = sipAccounts.find((a) => a.id === accountId);
              appendSipLog('info', 'sip', 'Opened dialer for outgoing SIP test', acc?.name);
              setSelectedAccountId(accountId);
              switchTab('dialer');
              pushToast(
                settings.language === 'bn'
                  ? `${acc?.name ?? 'SIP'} সিলেক্ট করা হয়েছে। একটি নম্বর ডায়াল করুন।`
                  : `${acc?.name ?? 'SIP'} selected. Dial any number to test outgoing audio.`,
                'info'
              );
            }}
            onRefreshNetwork={() => void refreshNetworkSnapshot()}
            onClearLogs={() => {
              setSipLogs([]);
              pushToast('Diagnostic logs cleared.', 'info');
            }}
            onLogEvent={appendSipLog}
          />
        )}

        {activeView === 'sms' && (
          <SmsView
            t={t}
            threads={smsThreads}
            contacts={contacts}
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            activeThreadId={activeThreadId}
            onSelectThread={(id) => {
              setActiveThreadId(id);
              setSmsThreads((prev) =>
                prev.map((th) => (th.id === id ? { ...th, unreadCount: 0 } : th))
              );
            }}
            onSendMessage={handleSendMessage}
            onStartNewThread={handleStartNewThread}
            onSimulateReply={handleSimulateReply}
            onDeleteThread={(id) => {
              setSmsThreads((prev) => prev.filter((th) => th.id !== id));
              if (activeThreadId === id) setActiveThreadId(null);
            }}
            onPlaceCall={handlePlaceCall}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            t={t}
            settings={settings}
            simAccounts={simAccounts}
            sipAccounts={sipAccounts}
            routingRules={routingRules}
            contacts={contacts}
            callHistory={callHistory}
            blockedNumbers={blockedNumbers}
            speedDial={speedDial}
            emergencyContacts={emergencyContacts}
            onUpdateSettings={(patch) => {
              setSettings((prev) => ({ ...prev, ...patch }));
              if (patch.defaultAccountId !== undefined) {
                setSelectedAccountId(patch.defaultAccountId);
              }
            }}
            onAddBlocked={handleAddBlocked}
            onRemoveBlocked={handleRemoveBlocked}
            onUpdateSpeedDial={handleUpdateSpeedDial}
            onAddEmergency={handleAddEmergency}
            onRemoveEmergency={handleRemoveEmergency}
            onCallVoicemail={() =>
              handlePlaceCall(settings.voicemailNumber, settings.defaultAccountId || 'none')
            }
            onPlaceCall={handlePlaceCall}
            onExportContactsVcf={handleExportContactsVcf}
            onImportContactsVcf={handleImportContactsVcf}
            onExportBackup={handleExportBackup}
            onExportEncryptedBackup={handleExportEncryptedBackup}
            onImportBackup={handleImportBackup}
            onResetAllData={handleResetAllData}
            onLockNow={() => setIsLocked(true)}
            onOpenBlueprint={() => setActiveView('settings')}
            onOpenSip={() => setActiveView('sip')}
            updateAvailable={appUpdate.updateAvailable}
            checkingUpdates={appUpdate.checking}
            updateStatusText={appUpdate.statusText}
            lastCheckedAt={appUpdate.lastCheckedAt}
            onCheckForUpdates={() => {
              appUpdate.checkForUpdates();
            }}
            onApplyUpdate={appUpdate.applyUpdate}
            appUpdate={appUpdate}
            isNativeApp={nativeApp}
            nativePermissions={nativePerms}
            sipRuntimeStatus={sipRuntimeStatus}
            onForceReconnectSip={async () => {
              const ok = await nativeForceReconnectSip();
              await refreshSipRuntimeStatus();
              pushToast(
                ok
                  ? settings.language === 'bn'
                    ? 'SIP পুনরায় সংযোগ শুরু হয়েছে।'
                    : 'SIP reconnect triggered.'
                  : settings.language === 'bn'
                    ? 'SIP সংযোগ চালু করা যায়নি।'
                    : 'Could not trigger SIP reconnect.',
                ok ? 'success' : 'error'
              );
            }}
            onRequestNativePermissions={() => void handleRequestNativePermissions()}
            onRefreshDeviceData={() => void refreshNativeData(false)}
            onOpenAppSettings={() => void nativeOpenAppSettings()}
            onAddSip={handleAddSip}
            onUpdateSip={handleUpdateSip}
            onDeleteSip={handleDeleteSip}
            onToggleEnableSip={handleToggleEnableSip}
            onRegisterSip={handleRegisterSip}
            onUnregisterSip={handleUnregisterSip}
            onCheckAllSips={handleCheckAllSips}
            onOpenBatterySetup={() => setShowBatterySetup(true)}
            onOpenDefaultDialer={() => {
              void nativeOpenDefaultDialerPrompt().then((res) => {
                if (res.isDefaultDialer) {
                  pushToast('ProDialer is already your default phone app.', 'success');
                }
                void refreshNativeData(true);
              });
            }}
            onPickRingtone={() => {
              void nativePickSystemRingtone(settings.customRingtoneUri).then((res) => {
                if (res.picked && res.uri) {
                  setSettings((prev) => ({
                    ...prev,
                    ringtone: 'system',
                    customRingtoneUri: res.uri,
                    customRingtoneName: res.title || 'Custom Ringtone',
                  }));
                  pushToast(`Ringtone set to ${res.title || 'Custom Ringtone'}`, 'success');
                }
              });
            }}
            onPreviewRingtone={() => {
              if (isNativeAndroid() && settings.ringtone === 'system') {
                void nativePlayRingtone(settings.customRingtoneUri || '', false, 3500);
              } else {
                void nativeStopRingtone();
                playRingtoneBurst(settings.ringtone);
              }
            }}
          />
        )}
      </main>

      {/* Mobile Fixed Frosted Glass 5-Tab Bottom Navigation Bar: Home | History | Contacts | Keypad | Settings */}
      <nav
        aria-label="Mobile navigation"
        className="pd-glass-nav lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[72px] border-t grid grid-cols-5 items-stretch pointer-events-auto"
      >
        {mainNavItems.map((item) => {
          const active =
            activeView === item.id || (item.id === 'settings' && activeView === 'sip');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className="w-full h-full flex flex-col items-center justify-center gap-1 select-none touch-manipulation active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-[var(--pd-accent)]"
            >
              <span
                className={`px-4 py-1 rounded-full transition-colors pointer-events-none ${
                  active
                    ? 'bg-[var(--pd-accent)]/15 text-[var(--pd-accent)]'
                    : 'text-[#52647D] dark:text-[#94A3B8]'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[11px] whitespace-nowrap pointer-events-none ${
                  active
                    ? 'font-bold text-[var(--pd-accent)]'
                    : 'font-medium text-[#52647D] dark:text-[#94A3B8]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Full-Screen Incoming / Active Call Overlay */}
      {activeCall && (
        <ActiveCallOverlay
          call={activeCall}
          recordingAllowed={settings.callRecordingEnabled}
          dtmfEnabled={settings.dtmfTones}
          ringTimerEnabled={settings.ringTimerEnabled}
          callTimerEnabled={settings.callTimerEnabled}
          callerIdMode={settings.callerIdMode}
          onAnswer={handleAnswerCall}
          onReject={handleRejectCall}
          onHangup={handleHangupCall}
          onToggleMute={() => {
            if (activeCall.isNativeCall) {
              void nativeSetCallMuted(!activeCall.muted);
              return;
            }
            setActiveCall((p) => (p ? { ...p, muted: !p.muted } : null));
          }}
          onToggleSpeaker={() => {
            if (activeCall.isNativeCall) {
              void nativeSetCallSpeaker(!activeCall.speaker);
              return;
            }
            setActiveCall((p) => (p ? { ...p, speaker: !p.speaker } : null));
          }}
          onToggleHold={() => {
            if (activeCall.isNativeCall) {
              void nativeSetCallHold(!activeCall.hold);
              return;
            }
            setActiveCall((p) => (p ? { ...p, hold: !p.hold } : null));
          }}
          onToggleBluetooth={() => {
            if (activeCall.isNativeCall) {
              const next = !activeCall.bluetooth;
              void nativeSetCallBluetooth(next).then((res) => {
                if (next && !res.ok) {
                  pushToast(
                    settings.language === 'bn'
                      ? 'কোনো ব্লুটুথ হেডসেট কানেক্ট পাওয়া যায়নি।'
                      : 'No connected Bluetooth headset found.',
                    'warning'
                  );
                }
              });
              return;
            }
            setActiveCall((p) => (p ? { ...p, bluetooth: !p.bluetooth } : null));
          }}
          onToggleRecording={() =>
            setActiveCall((p) => (p ? { ...p, recording: !p.recording } : null))
          }
          onDtmf={(digit) => {
            if (activeCall.isNativeCall) {
              void nativeSendDtmf(digit);
            }
          }}
        />
      )}

      {/* App Lock Screen */}
      {isLocked && settings.appLockEnabled && (
        <AppLockScreen
          expectedPin={settings.appLockPin || '1234'}
          onUnlock={() => setIsLocked(false)}
        />
      )}

      {/* Mandatory Permission & Battery/Background Setup Gate */}
      <PermissionGateModal
        open={showPermissionGate}
        blocking={blockingGateOpen}
        isNativeApp={nativeApp}
        lang={settings.language}
        deviceInfo={deviceInfo}
        permissions={nativePerms}
        autostartConfirmed={autostartConfirmed}
        onRequestRuntimePermissions={() => void handleRequestNativePermissions()}
        onRequestBattery={() => {
          void nativeRequestBatteryOptimization().then(() => {
            void refreshNativeData(true);
          });
        }}
        onOpenAutostart={() => {
          void nativeOpenAutostartSettings();
        }}
        onConfirmAutostart={handleConfirmAutostart}
        onOpenOverlayPopups={() => {
          void nativeOpenOverlayAndLockScreenSettings().then(() => {
            void refreshNativeData(true);
          });
        }}
        onRefreshStatus={() => void refreshNativeData(false)}
        onOpenAppSettings={() => void nativeOpenAppSettings()}
        onClose={() => {
          setShowBatterySetup(false);
          if (allNativeReady) {
            setGateDismissedAfterReady(true);
            try {
              window.localStorage.setItem('prodialer_setup_completed_v1', 'true');
            } catch {
              // Ignore storage errors
            }
          }
        }}
      />

      {/* Global SIM Picker Modal (for calls triggered outside Dialer when Ask every time is set) */}
      {pendingSimCall && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose SIM to call"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  Choose SIM card
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8]">
                  {pendingSimCall.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingSimCall(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {simAccounts
                .filter((s) => s.enabled)
                .map((sim) => (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => {
                      if (rememberDefaultSimGlobal) {
                        setSettings((prev) => ({ ...prev, defaultSimId: sim.id }));
                      }
                      const target = pendingSimCall;
                      setPendingSimCall(null);
                      handlePlaceCall(target.number, sim.id, target.contact);
                    }}
                    className="w-full h-14 px-4 rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] hover:border-[#16A34A] flex items-center gap-3 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                        {sim.label}
                      </div>
                      <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                        {sim.carrier}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
            <label className="flex items-center gap-2.5 pt-1 px-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberDefaultSimGlobal}
                onChange={(e) => setRememberDefaultSimGlobal(e.target.checked)}
                className="w-4 h-4 accent-[var(--pd-accent)] rounded"
              />
              <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
                Set as default SIM for future calls
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Global Calling Account Picker Modal (when Default Calling Account is set to None) */}
      {pendingAccountCall && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose calling account"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1220] dark:text-white">
                  {settings.language === 'bn'
                    ? 'কলিং একাউন্ট বাছাই করুন'
                    : 'Choose calling account'}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-[#AAB7CC]">
                  {pendingAccountCall.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingAccountCall(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-[#AAB7CC] hover:bg-slate-900/5 dark:hover:bg-white/10"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {simAccounts
                .filter((s) => s.enabled)
                .map((sim) => (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => {
                      if (rememberDefaultAccountGlobal) {
                        setSettings((prev) => ({ ...prev, defaultAccountId: sim.id }));
                        setSelectedAccountId(sim.id);
                      }
                      const target = pendingAccountCall;
                      setPendingAccountCall(null);
                      handlePlaceCall(target.number, sim.id, target.contact);
                    }}
                    className="pd-glass-subtle w-full h-14 px-4 rounded-2xl hover:border-emerald-500/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                        {sim.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#AAB7CC] truncate">
                        {sim.carrier}
                      </div>
                    </div>
                  </button>
                ))}
              {sipAccounts
                .filter((s) => s.enabled && s.callMode !== 'incoming_only')
                .map((sip) => (
                  <button
                    key={sip.id}
                    type="button"
                    onClick={() => {
                      if (rememberDefaultAccountGlobal) {
                        setSettings((prev) => ({ ...prev, defaultAccountId: sip.id }));
                        setSelectedAccountId(sip.id);
                      }
                      const target = pendingAccountCall;
                      setPendingAccountCall(null);
                      handlePlaceCall(target.number, sip.id, target.contact);
                    }}
                    className="pd-glass-subtle w-full h-14 px-4 rounded-2xl hover:border-[#3B82F6]/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#3B82F6] text-white flex items-center justify-center shrink-0 text-[11px] font-bold">
                      SIP
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                        {sip.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-[#AAB7CC] truncate">
                        {sip.username}@{sip.domain}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
            <label className="flex items-center gap-2.5 pt-1 px-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberDefaultAccountGlobal}
                onChange={(e) => setRememberDefaultAccountGlobal(e.target.checked)}
                className="w-4 h-4 accent-[var(--pd-accent)] rounded"
              />
              <span className="text-xs font-medium text-slate-600 dark:text-[#AAB7CC]">
                {settings.language === 'bn'
                  ? 'পরবর্তী কলের জন্য ডিফল্ট হিসেবে সেট করুন'
                  : 'Set as default calling account'}
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Honest SIP VoIP Engine Unavailable Sheet (Android APK) */}
      {sipUnavailablePrompt && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="SIP call unavailable"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  {settings.language === 'bn'
                    ? 'SIP ভয়েস কল চালু নেই'
                    : 'SIP voice app required'}
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] mt-0.5">
                  {sipUnavailablePrompt.number} · {sipUnavailablePrompt.sipName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSipUnavailablePrompt(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#52647D] dark:text-[#CBD5E1]">
              {settings.language === 'bn'
                ? 'ProDialer-এর ভেতরে এখনো বিল্ট-ইন SIP ভয়েস ইঞ্জিন (PJSIP/Linphone SDK) নেই এবং আপনার ফোনে কোনো SIP অ্যাপ (যেমন Linphone বা Zoiper) ইনস্টল পাওয়া যায়নি। আপনি চাইলে এখনই সিম দিয়ে কল করতে পারেন।'
                : 'ProDialer does not yet include a built-in SIP audio engine (PJSIP/Linphone SDK), and no SIP app (like Linphone or Zoiper) was found on this phone. You can call this number via SIM instead.'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = sipUnavailablePrompt;
                  setSipUnavailablePrompt(null);
                  const fallbackSim =
                    settings.defaultSimId !== 'ask' &&
                    simAccounts.some((s) => s.id === settings.defaultSimId && s.enabled)
                      ? settings.defaultSimId
                      : simAccounts.find((s) => s.enabled)?.id ?? 'sim-1';
                  handlePlaceCall(target.number, fallbackSim, target.contact);
                }}
                className="w-full h-12 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4" />
                {settings.language === 'bn' ? 'সিম দিয়ে কল করুন' : 'Call via SIM'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSipUnavailablePrompt(null);
                  setActiveView('settings');
                }}
                className="w-full h-11 rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9] text-xs font-semibold transition-colors"
              >
                {settings.language === 'bn' ? 'SIP সেটিংস দেখুন' : 'Open SIP Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Status Banner */}
      <OfflineBanner />

      {/* App Update Available Banner (shown when dialog is minimized/closed) */}
      {appUpdate.updateAvailable && !appUpdate.dialogOpen && (
        <div
          role="status"
          className="pd-glass-strong fixed bottom-20 lg:bottom-5 right-4 z-50 flex items-center gap-3 rounded-2xl text-[#0B1220] dark:text-white px-4 py-3"
        >
          <span className="text-xs font-medium">
            {settings.language === 'bn'
              ? `নতুন আপডেট${appUpdate.latestVersionName ? ` v${appUpdate.latestVersionName}` : ''}`
              : `New update${appUpdate.latestVersionName ? ` v${appUpdate.latestVersionName}` : ''}`}
          </span>
          <button
            type="button"
            onClick={appUpdate.openDialog}
            className="pd-glass-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {settings.language === 'bn' ? 'আপডেট করুন' : 'Update Now'}
          </button>
        </div>
      )}

      {/* Full Premium Glass App Update Dialog */}
      <AppUpdateDialog lang={settings.language} state={appUpdate} />

      {/* Non-blocking Frosted Glass Toast Messages */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pd-animate-in px-4 py-3 rounded-2xl text-xs font-medium border backdrop-blur-md shadow-lg pointer-events-auto ${
                toast.kind === 'error'
                  ? 'bg-rose-950/88 text-rose-100 border-rose-500/50'
                  : toast.kind === 'warning'
                  ? 'bg-amber-950/88 text-amber-100 border-amber-500/50'
                  : toast.kind === 'success'
                  ? 'bg-[#14233D]/90 text-white border-[#3B82F6]/60'
                  : 'bg-[#0B1220]/88 text-white border-white/18'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
