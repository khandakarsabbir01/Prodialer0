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
