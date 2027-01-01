import type { CallRecord, Contact, SimAccount } from '../types/prodialer';

export interface NativePermissionStatus {
  contacts: boolean;
  writeContacts: boolean;
  callLog: boolean;
  phone: boolean;
  callPhone: boolean;
  readPhoneState: boolean;
  sms: boolean;
  microphone: boolean;
  notifications: boolean;
  batteryUnrestricted: boolean;
  overlayPopups: boolean;
  fullScreenIntent?: boolean;
  isDefaultDialer: boolean;
}

export interface NativeDeviceInfo {
  manufacturer: string;
  model: string;
  sdkInt: number;
  isMiui: boolean;
  osLabel: string;
}

interface NativePluginApi {
  getDeviceInfo: () => Promise<NativeDeviceInfo>;
  getPermissionStatus: () => Promise<NativePermissionStatus>;
  checkAndRequestPermissions: () => Promise<NativePermissionStatus>;
  requestBatteryOptimization: () => Promise<{ opened: boolean; batteryUnrestricted: boolean }>;
  openAutostartSettings: () => Promise<{ opened: boolean }>;
  openOverlayAndLockScreenSettings: () => Promise<{ opened: boolean; overlayPopups: boolean }>;
  getDeviceContacts: () => Promise<{
    contacts: Contact[];
    permissionDenied?: boolean;
    error?: string;
  }>;
  addDeviceContact: (payload: {
    name: string;
    phone: string;
    email?: string;
    company?: string;
  }) => Promise<{ saved: boolean; permissionDenied?: boolean; error?: string }>;
  getDeviceCallLog: () => Promise<{
    records: CallRecord[];
    permissionDenied?: boolean;
    error?: string;
  }>;
  getSimCards: () => Promise<{
    sims: SimAccount[];
    permissionDenied?: boolean;
  }>;
  placeCall: (payload: {
    number: string;
    simSlot: number;
  }) => Promise<{ placed: boolean; mode?: 'direct' | 'dialer'; error?: string }>;
  sendSms: (payload: {
    number: string;
    body: string;
    simSlot: number;
  }) => Promise<{ sent: boolean; mode?: 'direct' | 'composer'; error?: string }>;
  openExternalApp: (payload: {
    url: string;
    packageName?: string;
  }) => Promise<{ opened: boolean; error?: string }>;
  openAppSettings: () => Promise<{ opened: boolean; error?: string }>;
  openDefaultDialerPrompt: () => Promise<{
    isDefaultDialer: boolean;
    opened: boolean;
    error?: string;
  }>;
  getLaunchNumber: () => Promise<{ number: string }>;
  setSystemBarsTheme: (payload: {
    dark: boolean;
    backgroundColor?: string;
  }) => Promise<{ applied: boolean }>;
  checkSipServer: (payload: {
    host: string;
    port: number;
    transport: string;
    domain?: string;
    username?: string;
  }) => Promise<{
    reachable: boolean;
    sipResponded: boolean;
    statusCode?: number;
    latencyMs?: number;
    status: 'registered' | 'failed';
    error?: string | null;
  }>;
  updateSipStatusNotification: (payload: {
    accounts: Array<{
      name: string;
      enabled: boolean;
      status: string;
      callMode?: string;
      latencyMs?: number | null;
      error?: string | null;
    }>;
  }) => Promise<{ shown: boolean; error?: string }>;
  getDefaultRingtoneInfo: () => Promise<{ uri: string; title: string }>;
  pickSystemRingtone: (payload?: { currentUri?: string }) => Promise<{
    picked: boolean;
    uri?: string;
    title?: string;
    error?: string;
  }>;
  playRingtone: (payload: {
    uri?: string;
    loop?: boolean;
    previewMs?: number;
  }) => Promise<{ playing: boolean }>;
  stopRingtone: () => Promise<{ stopped: boolean }>;
  readClipboard: () => Promise<{ text: string }>;
  getDeviceCountryIso: () => Promise<{ iso: string }>;
  registerSipAccounts: (payload: {
    accounts: Array<{
      id: string;
      name: string;
      shortLabel: string;
      host: string;
      domain: string;
      port: number;
      transport: string;
      username: string;
      authUsername?: string;
      password: string;
      enabled: boolean;
      callMode?: string;
      stunServer?: string;
      turnServer?: string;
      turnUsername?: string;
      turnPassword?: string;
    }>;
    options?: SipServiceOptions;
  }) => Promise<{ ok: boolean; count?: number; serviceRunning?: boolean; error?: string }>;
  getSipRuntimeStatus?: () => Promise<SipRuntimeStatus>;
  forceReconnectSip?: () => Promise<{ ok: boolean; error?: string }>;
  getNetworkInfo?: () => Promise<{
    connected: boolean;
    validated?: boolean;
    type: string;
    metered?: boolean;
    downlinkKbps?: number;
    uplinkKbps?: number;
    error?: string;
  }>;
  getUpdateSettings?: () => Promise<NativeUpdateSettings>;
  setUpdateSettings?: (payload: {
    autoCheck: boolean;
    autoDownloadWifi: boolean;
    allowMobileData: boolean;
  }) => Promise<NativeUpdateSettings>;
  checkForAppUpdate?: () => Promise<NativeUpdateReleaseInfo>;
  skipAppUpdateVersion?: (payload: { versionCode: number }) => Promise<{ ok: boolean }>;
  startAppUpdateDownload?: (payload: {
    url: string;
    sha256?: string;
    size?: number;
    resume?: boolean;
  }) => Promise<{ started: boolean; error?: string }>;
  pauseAppUpdateDownload?: () => Promise<{ ok: boolean }>;
  cancelAppUpdateDownload?: () => Promise<{ ok: boolean }>;
  installAppUpdate?: () => Promise<{
    started: boolean;
    needsPermission?: boolean;
    error?: string;
  }>;
  openInstallPermissionSettings?: () => Promise<{ opened: boolean }>;
  placeSipCall: (payload: {
    accountId?: string;
    name?: string;
    shortLabel?: string;
    number: string;
    host?: string;
    domain?: string;
    port?: number;
    transport?: string;
    username?: string;
    authUsername?: string;
    password?: string;
    callMode?: string;
    stunServer?: string;
    turnServer?: string;
    turnUsername?: string;
    turnPassword?: string;
  }) => Promise<{ launched: boolean; mode?: string; noHandler?: boolean; error?: string }>;
  getActiveNativeCall: () => Promise<NativeCallStateEvent>;
  answerNativeCall: () => Promise<{ ok: boolean }>;
  rejectNativeCall: () => Promise<{ ok: boolean }>;
  hangupNativeCall: () => Promise<{ ok: boolean }>;
  setNativeCallMuted: (payload: { muted: boolean }) => Promise<{ ok: boolean }>;
  setNativeCallSpeaker: (payload: { speaker: boolean }) => Promise<{ ok: boolean }>;
  setNativeCallBluetooth: (payload: { enabled: boolean }) => Promise<{ ok: boolean; available?: boolean }>;
  setNativeCallHold: (payload: { hold: boolean }) => Promise<{ ok: boolean }>;
  sendNativeDtmf: (payload: { digit: string }) => Promise<{ ok: boolean }>;
  addListener?: (
    eventName: 'nativeCallState' | 'sipRegistrationState' | 'appUpdateProgress',
    listenerFunc: (event: any) => void
  ) =>
    | { remove: () => Promise<void> | void }
    | Promise<{ remove: () => Promise<void> | void }>;
}

export interface NativeCallStateEvent {
  active: boolean;
  callId?: string;
  accountKind?: 'sim' | 'sip';
  accountId?: string;
  accountLabel?: string;
  phase: 'ringing' | 'connecting' | 'active' | 'ended';
  direction?: 'incoming' | 'outgoing';
  number?: string;
  displayName?: string;
  ringStartedAt?: number;
  startedAt?: number;
  muted?: boolean;
  speaker?: boolean;
  bluetooth?: boolean;
  bluetoothAvailable?: boolean;
  hold?: boolean;
  error?: string;
  txPackets?: number;
  rxPackets?: number;
  codec?: string;
  natMode?: string;
  algDetected?: boolean;
  audioState?: string;
  failureReason?: string;
  audioRoute?: string;
  rtpLocalEndpoint?: string;
  rtpRemoteEndpoint?: string;
  micReady?: boolean;
  speakerReady?: boolean;
}

export interface NativeSipRegistrationEvent {
  accountId: string;
  status: 'registered' | 'failed' | 'registering';
  latencyMs?: number;
  statusCode?: number;
  error?: string;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      Plugins?: {
        ProDialerNative?: NativePluginApi;
      };
    };
  }
}

export function getNativePlugin(): NativePluginApi | null {
  if (typeof window === 'undefined') return null;
  return window.Capacitor?.Plugins?.ProDialerNative ?? null;
}

export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Capacitor?.Plugins?.ProDialerNative) return true;
  if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.() === 'android') {
    return true;
  }
  return false;
}

export async function nativeGetDeviceInfo(): Promise<NativeDeviceInfo | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    return await plugin.getDeviceInfo();
  } catch {
    return null;
  }
}

export async function nativeGetPermissionStatus(): Promise<NativePermissionStatus | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    return await plugin.getPermissionStatus();
  } catch {
    return null;
  }
}

export async function nativeRequestPermissions(): Promise<NativePermissionStatus | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    return await plugin.checkAndRequestPermissions();
  } catch {
    return null;
  }
}

export async function nativeRequestBatteryOptimization(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.requestBatteryOptimization();
    return Boolean(res.batteryUnrestricted);
  } catch {
    return false;
  }
}

export async function nativeOpenAutostartSettings(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openAutostartSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativeOpenOverlayAndLockScreenSettings(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openOverlayAndLockScreenSettings();
    return Boolean(res.opened || res.overlayPopups);
  } catch {
    return false;
  }
}

export async function nativeGetDeviceContacts(): Promise<Contact[] | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getDeviceContacts();
    if (res.permissionDenied) return null;
    return Array.isArray(res.contacts) ? res.contacts : [];
  } catch {
    return null;
  }
}

export async function nativeAddDeviceContact(payload: {
  name: string;
  phone: string;
  email?: string;
  company?: string;
}): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.addDeviceContact(payload);
    return Boolean(res.saved);
  } catch {
    return false;
  }
}

export async function nativeGetDeviceCallLog(): Promise<CallRecord[] | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getDeviceCallLog();
    if (res.permissionDenied) return null;
    return Array.isArray(res.records) ? res.records : [];
  } catch {
    return null;
  }
}

export async function nativeGetSimCards(): Promise<SimAccount[] | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getSimCards();
    if (res.permissionDenied || !Array.isArray(res.sims) || res.sims.length === 0) return null;
    return res.sims;
  } catch {
    return null;
  }
}

export async function nativePlaceCall(number: string, simSlot: number): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.placeCall({ number, simSlot });
    return Boolean(res.placed);
  } catch {
    return false;
  }
}

export async function nativeSendSms(number: string, body: string, simSlot: number): Promise<{
  sent: boolean;
  mode?: 'direct' | 'composer';
}> {
  const plugin = getNativePlugin();
  if (!plugin) return { sent: false };
  try {
    const res = await plugin.sendSms({ number, body, simSlot });
    return { sent: Boolean(res.sent), mode: res.mode };
  } catch {
    return { sent: false };
  }
}

export async function nativeOpenExternalApp(url: string, packageName?: string): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openExternalApp({ url, packageName });
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativeOpenAppSettings(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openAppSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function nativeGetLaunchNumber(): Promise<string> {
  const plugin = getNativePlugin();
  if (!plugin) return '';
  try {
    const res = await plugin.getLaunchNumber();
    return res.number || '';
  } catch {
    return '';
  }
}

export async function nativeSetSystemBarsTheme(
  dark: boolean,
  backgroundColor?: string
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.setSystemBarsTheme) return false;
  try {
    const res = await plugin.setSystemBarsTheme({ dark, backgroundColor });
    return Boolean(res.applied);
  } catch {
    return false;
  }
}

export interface SipProbeResult {
  reachable: boolean;
  sipResponded: boolean;
  statusCode?: number;
  latencyMs?: number;
  status: 'registered' | 'failed';
  error?: string | null;
}

export async function nativeCheckSipServer(payload: {
  host: string;
  port: number;
  transport: string;
  domain?: string;
  username?: string;
}): Promise<SipProbeResult | null> {
  const plugin = getNativePlugin();
  if (!plugin?.checkSipServer) return null;
  try {
    return await plugin.checkSipServer(payload);
  } catch {
    return {
      reachable: false,
      sipResponded: false,
      status: 'failed',
      error: 'Server check failed',
    };
  }
}

export async function nativeUpdateSipStatusNotification(
  accounts: Array<{
    name: string;
    enabled: boolean;
    status: string;
    callMode?: string;
    latencyMs?: number | null;
    error?: string | null;
  }>
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.updateSipStatusNotification) return false;
  try {
    const res = await plugin.updateSipStatusNotification({ accounts });
    return Boolean(res.shown);
  } catch {
    return false;
  }
}

export async function nativeOpenDefaultDialerPrompt(): Promise<{
  isDefaultDialer: boolean;
  opened: boolean;
}> {
  const plugin = getNativePlugin();
  if (!plugin?.openDefaultDialerPrompt) return { isDefaultDialer: false, opened: false };
  try {
    const res = await plugin.openDefaultDialerPrompt();
    return { isDefaultDialer: Boolean(res.isDefaultDialer), opened: Boolean(res.opened) };
  } catch {
    return { isDefaultDialer: false, opened: false };
  }
}

export async function nativeGetDefaultRingtoneInfo(): Promise<{
  uri: string;
  title: string;
} | null> {
  const plugin = getNativePlugin();
  if (!plugin?.getDefaultRingtoneInfo) return null;
  try {
    return await plugin.getDefaultRingtoneInfo();
  } catch {
    return null;
  }
}

export async function nativePickSystemRingtone(currentUri?: string): Promise<{
  picked: boolean;
  uri?: string;
  title?: string;
}> {
  const plugin = getNativePlugin();
  if (!plugin?.pickSystemRingtone) return { picked: false };
  try {
    const res = await plugin.pickSystemRingtone({ currentUri: currentUri || '' });
    return { picked: Boolean(res.picked), uri: res.uri, title: res.title };
  } catch {
    return { picked: false };
  }
}

export async function nativePlayRingtone(
  uri?: string,
  loop = false,
  previewMs = 4000
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.playRingtone) return false;
  try {
    const res = await plugin.playRingtone({ uri: uri || '', loop, previewMs });
    return Boolean(res.playing);
  } catch {
    return false;
  }
}

export async function nativeStopRingtone(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin?.stopRingtone) return;
  try {
    await plugin.stopRingtone();
  } catch {
    // Ignore errors
  }
}

export async function nativeReadClipboard(): Promise<string> {
  const plugin = getNativePlugin();
  if (!plugin?.readClipboard) return '';
  try {
    const res = await plugin.readClipboard();
    return (res.text || '').trim();
  } catch {
    return '';
  }
}

export async function nativeGetDeviceCountryIso(): Promise<string> {
  const plugin = getNativePlugin();
  if (!plugin?.getDeviceCountryIso) return '';
  try {
    const res = await plugin.getDeviceCountryIso();
    return (res.iso || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export interface SipServiceOptions {
  backgroundServiceEnabled: boolean;
  autoRegistration: boolean;
  autoReconnect: boolean;
  startOnBoot: boolean;
  backgroundCallNotification: boolean;
}

export interface SipRuntimeStatus {
  serviceRunning: boolean;
  status: 'registered' | 'registering' | 'failed' | 'connecting' | 'stopped' | string;
  registeredCount: number;
  accountCount: number;
  lastRegisteredAtMs: number;
  lastError: string;
  backgroundServiceEnabled: boolean;
  autoRegistration: boolean;
  autoReconnect: boolean;
  startOnBoot: boolean;
  backgroundCallNotification: boolean;
  batteryUnrestricted: boolean;
  notifications: boolean;
  fullScreenIntent: boolean;
}

export async function nativeRegisterSipAccounts(
  accounts: Array<{
    id: string;
    name: string;
    shortLabel: string;
    host: string;
    domain: string;
    port: number;
    transport: string;
    username: string;
    authUsername?: string;
    password: string;
    enabled: boolean;
    callMode?: string;
    stunServer?: string;
    turnServer?: string;
    turnUsername?: string;
    turnPassword?: string;
  }>,
  options?: SipServiceOptions
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.registerSipAccounts) return false;
  try {
    const res = await plugin.registerSipAccounts({ accounts, options });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeGetSipRuntimeStatus(): Promise<SipRuntimeStatus | null> {
  const plugin = getNativePlugin();
  if (!plugin?.getSipRuntimeStatus) return null;
  try {
    return await plugin.getSipRuntimeStatus();
  } catch {
    return null;
  }
}

export async function nativeForceReconnectSip(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.forceReconnectSip) return false;
  try {
    const res = await plugin.forceReconnectSip();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export interface NativeNetworkInfoResult {
  connected: boolean;
  validated?: boolean;
  type: string;
  metered?: boolean;
  downlinkKbps?: number;
  uplinkKbps?: number;
}

export async function nativeGetNetworkInfo(): Promise<NativeNetworkInfoResult | null> {
  const plugin = getNativePlugin();
  if (!plugin?.getNetworkInfo) return null;
  try {
    return await plugin.getNetworkInfo();
  } catch {
    return null;
  }
}

export async function nativePlaceSipCall(
  payload: {
    accountId?: string;
    name?: string;
    shortLabel?: string;
    number: string;
    host?: string;
    domain?: string;
    port?: number;
    transport?: string;
    username?: string;
    authUsername?: string;
    password?: string;
    callMode?: string;
    stunServer?: string;
    turnServer?: string;
    turnUsername?: string;
    turnPassword?: string;
  }
): Promise<{ launched: boolean; mode?: string; noHandler?: boolean; error?: string }> {
  const plugin = getNativePlugin();
  if (!plugin?.placeSipCall) return { launched: false, noHandler: true };
  try {
    const res = await plugin.placeSipCall(payload);
    return {
      launched: Boolean(res.launched),
      mode: res.mode,
      noHandler: Boolean(res.noHandler),
      error: res.error,
    };
  } catch {
    return { launched: false, noHandler: true };
  }
}

export async function nativeGetActiveCall(): Promise<NativeCallStateEvent | null> {
  const plugin = getNativePlugin();
  if (!plugin?.getActiveNativeCall) return null;
  try {
    return await plugin.getActiveNativeCall();
  } catch {
    return null;
  }
}

export async function nativeAnswerCall(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.answerNativeCall) return false;
  try {
    const res = await plugin.answerNativeCall();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeRejectCall(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.rejectNativeCall) return false;
  try {
    const res = await plugin.rejectNativeCall();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeHangupCall(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.hangupNativeCall) return false;
  try {
    const res = await plugin.hangupNativeCall();
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeSetCallMuted(muted: boolean): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.setNativeCallMuted) return false;
  try {
    const res = await plugin.setNativeCallMuted({ muted });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeSetCallSpeaker(speaker: boolean): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.setNativeCallSpeaker) return false;
  try {
    const res = await plugin.setNativeCallSpeaker({ speaker });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeSetCallBluetooth(
  enabled: boolean
): Promise<{ ok: boolean; available?: boolean }> {
  const plugin = getNativePlugin();
  if (!plugin?.setNativeCallBluetooth) return { ok: false };
  try {
    const res = await plugin.setNativeCallBluetooth({ enabled });
    return { ok: Boolean(res.ok), available: res.available };
  } catch {
    return { ok: false };
  }
}

export async function nativeSetCallHold(hold: boolean): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.setNativeCallHold) return false;
  try {
    const res = await plugin.setNativeCallHold({ hold });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function nativeSendDtmf(digit: string): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.sendNativeDtmf) return false;
  try {
    const res = await plugin.sendNativeDtmf({ digit });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

type RemovableHandle = { remove?: () => Promise<void> | void };

function subscribePluginEvent<T>(
  eventName: 'nativeCallState' | 'sipRegistrationState' | 'appUpdateProgress',
  cb: (event: T) => void
): () => void {
  const plugin = getNativePlugin();
  if (!plugin?.addListener) return () => {};
  let removed = false;
  let handle: RemovableHandle | null = null;

  const safeRemove = (h: RemovableHandle | null) => {
    if (!h?.remove) return;
    try {
      const res = h.remove();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  try {
    const maybePromise = plugin.addListener(eventName, (event: T) => {
      if (!removed) cb(event);
    });
    if (maybePromise && typeof (maybePromise as Promise<RemovableHandle>).then === 'function') {
      (maybePromise as Promise<RemovableHandle>)
        .then((h) => {
          if (removed) {
            safeRemove(h);
          } else {
            handle = h;
          }
        })
        .catch(() => {});
    } else if (maybePromise) {
      handle = maybePromise as RemovableHandle;
    }
  } catch {
    // Ignore unsupported listener registration errors
  }

  return () => {
    removed = true;
    safeRemove(handle);
    handle = null;
  };
}

export function subscribeNativeCallState(
  cb: (event: NativeCallStateEvent) => void
): () => void {
  return subscribePluginEvent<NativeCallStateEvent>('nativeCallState', cb);
}

export function subscribeSipRegistrationState(
  cb: (event: NativeSipRegistrationEvent) => void
): () => void {
  return subscribePluginEvent<NativeSipRegistrationEvent>('sipRegistrationState', cb);
}

export type AppUpdateDownloadState =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready'
  | 'error'
  | 'cancelled';

export interface AppUpdateProgressEvent {
  state: AppUpdateDownloadState;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  percent: number;
  message?: string;
  error?: string;
}

export interface NativeUpdateReleaseInfo {
  ok?: boolean;
  offline?: boolean;
  updateAvailable: boolean;
  currentVersionCode?: number;
  currentVersionName?: string;
  tagName?: string;
  versionName?: string;
  versionCode?: number;
  minSupportedVersionCode?: number;
  apkUrl?: string;
  apkSize?: number;
  sha256?: string;
  releaseNotes?: string;
  publishedAt?: string;
  checkedAtMs?: number;
  error?: string;
}

export interface NativeUpdateSettings {
  autoCheck: boolean;
  autoDownloadWifi: boolean;
  allowMobileData: boolean;
  lastCheckedMs: number;
  currentVersionName: string;
  currentVersionCode: number;
  latestVersionName: string;
  latestVersionCode: number;
  latestTag: string;
  latestNotes: string;
  latestSize: number;
  latestApkUrl: string;
  latestSha256: string;
  minSupportedVersionCode: number;
  skippedVersionCode: number;
  canRequestInstallPackages: boolean;
  downloadState: AppUpdateDownloadState;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  lastDownloadError: string;
}

export async function nativeGetUpdateSettings(): Promise<NativeUpdateSettings | null> {
  const plugin = getNativePlugin();
  if (!plugin?.getUpdateSettings) return null;
  try {
    return await plugin.getUpdateSettings();
  } catch {
    return null;
  }
}

export async function nativeSetUpdateSettings(payload: {
  autoCheck: boolean;
  autoDownloadWifi: boolean;
  allowMobileData: boolean;
}): Promise<NativeUpdateSettings | null> {
  const plugin = getNativePlugin();
  if (!plugin?.setUpdateSettings) return null;
  try {
    return await plugin.setUpdateSettings(payload);
  } catch {
    return null;
  }
}

export async function nativeCheckForAppUpdate(): Promise<NativeUpdateReleaseInfo | null> {
  const plugin = getNativePlugin();
  if (!plugin?.checkForAppUpdate) return null;
  try {
    return await plugin.checkForAppUpdate();
  } catch {
    return null;
  }
}

export async function nativeSkipAppUpdateVersion(versionCode: number): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin?.skipAppUpdateVersion) return;
  try {
    await plugin.skipAppUpdateVersion({ versionCode });
  } catch {
    // Ignore errors
  }
}

export async function nativeStartAppUpdateDownload(payload: {
  url: string;
  sha256?: string;
  size?: number;
  resume?: boolean;
}): Promise<{ started: boolean; error?: string }> {
  const plugin = getNativePlugin();
  if (!plugin?.startAppUpdateDownload) return { started: false, error: 'Updater unavailable' };
  try {
    return await plugin.startAppUpdateDownload(payload);
  } catch {
    return { started: false, error: 'Could not start download' };
  }
}

export async function nativePauseAppUpdateDownload(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin?.pauseAppUpdateDownload) return;
  try {
    await plugin.pauseAppUpdateDownload();
  } catch {
    // Ignore errors
  }
}

export async function nativeCancelAppUpdateDownload(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin?.cancelAppUpdateDownload) return;
  try {
    await plugin.cancelAppUpdateDownload();
  } catch {
    // Ignore errors
  }
}

export async function nativeInstallAppUpdate(): Promise<{
  started: boolean;
  needsPermission?: boolean;
  error?: string;
}> {
  const plugin = getNativePlugin();
  if (!plugin?.installAppUpdate) return { started: false, error: 'Installer unavailable' };
  try {
    return await plugin.installAppUpdate();
  } catch {
    return { started: false, error: 'Could not open installer' };
  }
}

export async function nativeOpenInstallPermissionSettings(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin?.openInstallPermissionSettings) return false;
  try {
    const res = await plugin.openInstallPermissionSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export function subscribeAppUpdateProgress(
  cb: (event: AppUpdateProgressEvent) => void
): () => void {
  return subscribePluginEvent<AppUpdateProgressEvent>('appUpdateProgress', cb);
}
