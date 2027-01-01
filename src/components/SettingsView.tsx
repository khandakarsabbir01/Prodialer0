import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  Ban,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Fingerprint,
  Globe,
  Lock,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Sun,
  Upload,
  Voicemail,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  AccentTheme,
  AppSettings,
  BlockedNumber,
  CallerIdMode,
  CallRecord,
  Contact,
  EmergencyContact,
  RingtoneId,
  RoutingRules,
  SimAccount,
  SipAccount,
  SipAudioSecurity,
  SipCallMode,
  SpeedDialMap,
  ThemeMode,
} from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { playRingtoneBurst } from '../utils/audio';
import { COUNTRY_CODES } from '../utils/format';
import { SettingsToolsModals, type ActiveToolModal } from './SettingsToolsModals';
import { PWAInstallButton } from './PWAInstallButton';
import { SipAccountModal, type SipAccountDraft } from './SipAccountModal';
import { IptspDirectoryModal } from './IptspDirectoryModal';
import { IPTSP_OPERATORS, TOTAL_UNIQUE_PREFIXES } from '../utils/bdIptspMatcher';
import type { NativePermissionStatus, SipRuntimeStatus } from '../utils/nativeBridge';
import {
  clearBiometricCredential,
  enrollBiometricLock,
  hasEnrolledBiometric,
  isBiometricAvailable,
} from '../utils/security';
import { formatBytes, type AppUpdateState } from '../hooks/useAppUpdate';

interface SettingsViewProps {
  t: Translations;
  settings: AppSettings;
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  routingRules: RoutingRules;
  contacts: Contact[];
  callHistory: CallRecord[];
  blockedNumbers: BlockedNumber[];
  speedDial: SpeedDialMap;
  emergencyContacts: EmergencyContact[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddBlocked: (number: string, label?: string) => void;
  onRemoveBlocked: (id: string) => void;
  onUpdateSpeedDial: (digit: string, contactId: string | null) => void;
  onAddEmergency: (name: string, number: string, category: string) => void;
  onRemoveEmergency: (id: string) => void;
  onCallVoicemail: () => void;
  onPlaceCall: (number: string, accountId: string) => void;
  onExportContactsVcf: () => void;
  onImportContactsVcf: (file: File) => void;
  onExportBackup: () => void;
  onExportEncryptedBackup?: (passphrase: string) => Promise<void> | void;
  onImportBackup: (file: File, passphrase?: string) => void;
  onResetAllData: () => void;
  onLockNow: () => void;
  onOpenBlueprint: () => void;
  onOpenSip: () => void;
  updateAvailable: boolean;
  checkingUpdates: boolean;
  updateStatusText: string | null;
  lastCheckedAt: string | null;
  onCheckForUpdates: () => void;
  onApplyUpdate: () => void;
  appUpdate?: AppUpdateState;
  isNativeApp?: boolean;
  nativePermissions?: NativePermissionStatus | null;
  sipRuntimeStatus?: SipRuntimeStatus | null;
  onForceReconnectSip?: () => void;
  onRequestNativePermissions?: () => void;
  onRefreshDeviceData?: () => void;
  onOpenAppSettings?: () => void;
  onAddSip: (draft: SipAccountDraft) => void;
  onUpdateSip: (account: SipAccount) => void;
  onDeleteSip: (id: string) => void;
  onToggleEnableSip: (id: string) => void;
  onRegisterSip: (id: string) => void;
  onUnregisterSip: (id: string) => void;
  onCheckAllSips?: () => void;
  onOpenBatterySetup?: () => void;
  onOpenDefaultDialer?: () => void;
  onPickRingtone?: () => void;
  onPreviewRingtone?: () => void;
}

const ACCENT_OPTIONS: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'ocean', label: 'Ocean', swatch: '#2563EB' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669' },
  { id: 'violet', label: 'Violet', swatch: '#6D28D9' },
  { id: 'sunset', label: 'Sunset', swatch: '#C2410C' },
  { id: 'rose', label: 'Rose', swatch: '#BE123C' },
  { id: 'teal', label: 'Teal', swatch: '#0F766E' },
  { id: 'graphite', label: 'Graphite', swatch: '#334155' },
];

export function SettingsView({
  t,
  settings,
  simAccounts,
  sipAccounts,
  routingRules,
  contacts,
  callHistory,
  blockedNumbers,
  speedDial,
  emergencyContacts,
  onUpdateSettings,
  onAddBlocked,
  onRemoveBlocked,
  onUpdateSpeedDial,
  onAddEmergency,
  onRemoveEmergency,
  onCallVoicemail,
  onPlaceCall,
  onExportContactsVcf,
  onImportContactsVcf,
  onExportBackup,
  onExportEncryptedBackup,
  onImportBackup,
  onResetAllData,
  onLockNow,
  onOpenBlueprint,
  onOpenSip,
  updateAvailable,
  checkingUpdates,
  updateStatusText,
  lastCheckedAt,
  onCheckForUpdates,
  onApplyUpdate,
  appUpdate,
  isNativeApp,
  nativePermissions,
  sipRuntimeStatus,
  onForceReconnectSip,
  onRequestNativePermissions,
  onRefreshDeviceData,
  onOpenAppSettings,
  onAddSip,
  onUpdateSip,
  onDeleteSip,
  onToggleEnableSip,
  onRegisterSip,
  onUnregisterSip,
  onCheckAllSips,
  onOpenBatterySetup,
  onOpenDefaultDialer,
  onPickRingtone,
  onPreviewRingtone,
}: SettingsViewProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const vcfInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTool, setActiveTool] = useState<ActiveToolModal>(null);
  const [showSipModal, setShowSipModal] = useState(false);
  const [showIptspDir, setShowIptspDir] = useState(false);
  const [editingSip, setEditingSip] = useState<SipAccount | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioEnrolled, setBioEnrolled] = useState(() => hasEnrolledBiometric());
  const [encModal, setEncModal] = useState<{
    mode: 'export' | 'import';
    file?: File;
    passphrase: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void isBiometricAvailable().then((ok) => {
      if (active) setBioAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
          {t.settings.title}
        </h1>
        <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
          Appearance, Default Phone App, Dual SIM, SIP Security, Privacy Blocking, and Tools
        </p>
      </div>

      {/* Default Phone App / Android Native Permissions */}
      <section className="space-y-4">
        {isNativeApp ? (
          <div className="pd-glass rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                  Android Device Access
                </h2>
                <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
                  Allow access so ProDialer can display your phone contacts, call history, SIM cards, and place real calls.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(
                [
                  { label: 'Contacts', ok: Boolean(nativePermissions?.contacts) },
                  { label: 'Call Log', ok: Boolean(nativePermissions?.callLog) },
                  { label: 'Phone / SIM', ok: Boolean(nativePermissions?.phone) },
                  { label: 'SMS', ok: Boolean(nativePermissions?.sms) },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl px-3 py-2 border font-medium ${
                    item.ok
                      ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {item.label}: {item.ok ? 'Allowed' : 'Needed'}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {onRequestNativePermissions && (
                <button
                  type="button"
                  onClick={onRequestNativePermissions}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold"
                >
                  Allow Permissions
                </button>
              )}
              {onRefreshDeviceData && (
                <button
                  type="button"
                  onClick={onRefreshDeviceData}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync Phone Data
                </button>
              )}
              {onOpenAppSettings && (
                <button
                  type="button"
                  onClick={onOpenAppSettings}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                >
                  App Settings
                </button>
              )}
              {onOpenBatterySetup && (
                <button
                  type="button"
                  onClick={onOpenBatterySetup}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Background & Battery Setup
                </button>
              )}
              {onOpenDefaultDialer && (
                <button
                  type="button"
                  onClick={onOpenDefaultDialer}
                  className={`inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-xs font-semibold ${
                    nativePermissions?.isDefaultDialer
                      ? 'border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white'
                  }`}
                >
                  {nativePermissions?.isDefaultDialer
                    ? 'Default Dialer ✓'
                    : 'Set as Default Dialer'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <PWAInstallButton variant="card" />
        )}
      </section>

      {/* Appearance & Language */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
          {t.settings.appearance}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-2">
              Theme
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] dark:bg-[#060B14] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A]">
              {(
                [
                  { id: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
                  { id: 'light', label: t.settings.lightMode, icon: <Sun className="w-3.5 h-3.5" /> },
                  { id: 'dark', label: t.settings.darkMode, icon: <Moon className="w-3.5 h-3.5" /> },
                ] as { id: ThemeMode; label: string; icon: React.ReactNode }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: opt.id })}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    settings.theme === opt.id
                      ? 'bg-[var(--pd-accent)] text-white'
                      : 'text-[#52647D] dark:text-[#94A3B8]'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-2">
              {t.settings.language}
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] dark:bg-[#060B14] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'en' })}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  settings.language === 'en'
                    ? 'bg-[var(--pd-accent)] text-white'
                    : 'text-[#52647D] dark:text-[#94A3B8]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'bn' })}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  settings.language === 'bn'
                    ? 'bg-[var(--pd-accent)] text-white'
                    : 'text-[#52647D] dark:text-[#94A3B8]'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>
        </div>

        {/* Colour Theme Picker */}
        <div>
          <div className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-2.5">
            Colour theme
          </div>
          <div className="flex flex-wrap gap-3">
            {ACCENT_OPTIONS.map((opt) => {
              const selected = settings.accentTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ accentTheme: opt.id })}
                  className={`flex flex-col items-center gap-1.5 px-2.5 py-2 rounded-xl border transition-colors min-w-[66px] ${
                    selected
                      ? 'border-[var(--pd-accent)] bg-[#F4F7FB] dark:bg-[#111D33]'
                      : 'border-transparent hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]/60'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                    style={{ backgroundColor: opt.swatch }}
                  >
                    {selected ? '✓' : ''}
                  </span>
                  <span className="text-[11px] font-medium text-[#0B1526] dark:text-[#E2E8F0]">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <SettingToggle
            label="Pure black (OLED black)"
            description="Use true #000000 canvas in Dark mode to save battery on OLED displays."
            checked={settings.pureBlackOled}
            onChange={(v) => onUpdateSettings({ pureBlackOled: v })}
          />
        </div>
      </section>

      {/* Calling Defaults */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
          {t.settings.calling}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-2">
          <div>
            <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
              Default SIM for Calls
            </label>
            <select
              value={settings.defaultSimId}
              onChange={(e) =>
                onUpdateSettings({
                  defaultSimId: e.target.value as 'sim-1' | 'sim-2' | 'ask',
                })
              }
              className="pd-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0B1220] dark:text-white"
            >
              <option value="ask">
                {settings.language === 'bn'
                  ? 'কোনো ডিফল্ট নেই · প্রতিবার জিজ্ঞাসা করবে'
                  : 'No default · Ask every time'}
              </option>
              {simAccounts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} · {s.carrier}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
              Default Calling Account
            </label>
            <select
              value={
                settings.defaultAccountId === 'none' ||
                settings.defaultAccountId === 'ask' ||
                !settings.defaultAccountId ||
                (!simAccounts.some((s) => s.id === settings.defaultAccountId) &&
                  !sipAccounts.some((s) => s.id === settings.defaultAccountId))
                  ? 'none'
                  : settings.defaultAccountId
              }
              onChange={(e) => onUpdateSettings({ defaultAccountId: e.target.value })}
              className="pd-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0B1220] dark:text-white"
            >
              <option value="none">
                {settings.language === 'bn'
                  ? 'কোনোটিই না (None · প্রতিবার জিজ্ঞাসা করবে)'
                  : 'None · No default (Ask every time)'}
              </option>
              {simAccounts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} · {s.carrier}
                </option>
              ))}
              {sipAccounts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
              Calling Country (Auto)
            </label>
            <select
              value={settings.callingCountryCode}
              onChange={(e) => {
                const match = COUNTRY_CODES.find((c) => c.code === e.target.value);
                onUpdateSettings({
                  callingCountryCode: e.target.value,
                  callingCountryName: match?.name ?? 'Bangladesh',
                });
              }}
              className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={`${c.iso}-${c.code}`} value={c.code}>
                  {c.flag} {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
              Voicemail Number
            </label>
            <div className="flex gap-1.5">
              <input
                type="tel"
                value={settings.voicemailNumber}
                onChange={(e) => onUpdateSettings({ voicemailNumber: e.target.value })}
                className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono text-[#0B1526] dark:text-[#F1F5F9]"
              />
              <button
                type="button"
                onClick={onCallVoicemail}
                className="min-w-[44px] h-11 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white flex items-center justify-center shrink-0"
                title="Call voicemail"
                aria-label="Call voicemail"
              >
                <Voicemail className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <SettingToggle
            label="Dial pad tones (DTMF)"
            description="Play dual-tone frequencies when pressing dialpad numbers."
            checked={settings.dtmfTones}
            onChange={(v) => onUpdateSettings({ dtmfTones: v })}
          />
          <SettingToggle
            label="Vibrate on keypress"
            description="Trigger subtle haptic feedback on dialer buttons (supported devices)."
            checked={settings.vibrateOnKeypress}
            onChange={(v) => onUpdateSettings({ vibrateOnKeypress: v })}
          />
          <SettingToggle
            label="Call Recording"
            description={`Folder: ${settings.recordingFolder} · Subject to local consent laws.`}
            checked={settings.callRecordingEnabled}
            onChange={(v) => onUpdateSettings({ callRecordingEnabled: v })}
          />
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9]">Ringtone</div>
              <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                {settings.ringtone === 'system'
                  ? `Active: ${settings.customRingtoneName || 'Phone Default'}`
                  : 'Using built-in ProDialer alert tone.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={settings.ringtone}
                onChange={(e) => onUpdateSettings({ ringtone: e.target.value as RingtoneId })}
                className="h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
              >
                <option value="system">
                  {settings.customRingtoneUri
                    ? `Custom: ${settings.customRingtoneName || 'Phone Tone'}`
                    : 'Phone Default'}
                </option>
                <option value="modern">Modern Chime</option>
                <option value="classic">Classic Business</option>
                <option value="pulse">Soft Pulse</option>
                <option value="digital">Digital Tone</option>
              </select>
              {isNativeApp && onPickRingtone && (
                <button
                  type="button"
                  onClick={onPickRingtone}
                  className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap"
                >
                  Choose Tone
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (onPreviewRingtone) {
                    onPreviewRingtone();
                  } else {
                    playRingtoneBurst(settings.ringtone);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Preview
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Call Screen */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-2">
        <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9] mb-1">
          Call Screen
        </h2>
        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
          <SettingToggle
            label="Ring timer"
            description="Display elapsed seconds while an incoming or outgoing call is ringing."
            checked={settings.ringTimerEnabled}
            onChange={(v) => onUpdateSettings({ ringTimerEnabled: v })}
          />
          <SettingToggle
            label="Call timer"
            description="Display live call duration counter during active calls."
            checked={settings.callTimerEnabled}
            onChange={(v) => onUpdateSettings({ callTimerEnabled: v })}
          />
          <SettingToggle
            label="Full-screen incoming alert"
            description="Show full-screen Answer and Reject controls over the lock screen."
            checked={settings.incomingCallFullScreen}
            onChange={(v) => onUpdateSettings({ incomingCallFullScreen: v })}
          />
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9]">
                Caller ID source
              </div>
              <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                Control what is displayed on the active call screen.
              </div>
            </div>
            <select
              value={settings.callerIdMode}
              onChange={(e) =>
                onUpdateSettings({ callerIdMode: e.target.value as CallerIdMode })
              }
              className="h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
            >
              <option value="saved">Saved contacts</option>
              <option value="history">Contacts & history</option>
              <option value="minimal">Number only</option>
            </select>
          </div>
        </div>
      </section>

      {/* SIP Accounts & Engine */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
              SIP Accounts
            </h2>
            <p className="text-xs text-[#52647D] dark:text-[#94A3B8] tabular-nums">
              {sipAccounts.filter((s) => s.enabled && s.status === 'registered').length} online
              {sipAccounts.some((s) => s.enabled && s.status === 'failed')
                ? ` · ${sipAccounts.filter((s) => s.enabled && s.status === 'failed').length} server down`
                : ''}{' '}
              ({sipAccounts.length} total)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onCheckAllSips && (
              <button
                type="button"
                onClick={onCheckAllSips}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] text-xs font-semibold whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Check All
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingSip(null);
                setShowSipModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add SIP
            </button>
            <button
              type="button"
              onClick={onOpenSip}
              className="text-xs font-semibold text-[var(--pd-accent)] hover:underline whitespace-nowrap"
            >
              Failover →
            </button>
          </div>
        </div>

        {/* Inline SIP Account Cards */}
        <div className="space-y-2.5">
          {sipAccounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#1E2E4A] p-5 text-center text-xs text-[#52647D] dark:text-[#94A3B8]">
              No SIP accounts added yet. Tap Add SIP to configure one.
            </div>
          ) : (
            sipAccounts.map((acc) => {
              const isReg = acc.status === 'registered';
              const isDown = acc.status === 'failed';
              const isBusy = acc.status === 'registering' || acc.status === 'connecting';
              return (
                <div
                  key={acc.id}
                  className="pd-glass-subtle rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isReg
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                            : isDown
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                            : 'bg-white dark:bg-[#0C1424] text-[#52647D] dark:text-[#94A3B8]'
                        }`}
                      >
                        <Wifi className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] truncate">
                          {acc.username}@{acc.domain} · {acc.transport}:{acc.port}
                        </div>
                      </div>
                    </div>

                    <input
                      type="checkbox"
                      checked={acc.enabled}
                      onChange={() => onToggleEnableSip(acc.id)}
                      aria-label={`Enable ${acc.name}`}
                      className="w-5 h-5 accent-[var(--pd-accent)] shrink-0"
                    />
                  </div>

                  {/* Quick Call Direction Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#52647D] dark:text-[#94A3B8] font-medium">
                      Call Mode
                    </span>
                    <select
                      value={acc.callMode ?? 'both'}
                      onChange={(e) =>
                        onUpdateSip({ ...acc, callMode: e.target.value as SipCallMode })
                      }
                      aria-label={`Call mode for ${acc.name}`}
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#F1F5F9]"
                    >
                      <option value="both">Both (Call & Receive)</option>
                      <option value="incoming_only">Receive Only</option>
                      <option value="outgoing_only">Call Only</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D8E2EE] dark:border-[#1E2E4A] text-xs">
                    <div className="min-w-0">
                      <span
                        className={`font-semibold ${
                          isReg
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isDown
                            ? 'text-rose-600 dark:text-rose-400'
                            : isBusy
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[#52647D] dark:text-[#94A3B8]'
                        }`}
                      >
                        {isReg
                          ? `Online${acc.latencyMs ? ` · ${acc.latencyMs}ms` : ''}`
                          : isBusy
                          ? 'Checking...'
                          : isDown
                          ? acc.lastError || 'Server Down'
                          : 'Offline'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {isReg ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onRegisterSip(acc.id)}
                            className="font-semibold text-[var(--pd-accent)]"
                          >
                            Re-check
                          </button>
                          <button
                            type="button"
                            onClick={() => onUnregisterSip(acc.id)}
                            className="font-semibold text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
                          >
                            Disconnect
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!acc.enabled || isBusy}
                          onClick={() => onRegisterSip(acc.id)}
                          className="font-semibold text-emerald-600 dark:text-emerald-400 disabled:opacity-40"
                        >
                          {isDown ? 'Retry' : 'Check / Connect'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSip(acc);
                          setShowSipModal(true);
                        }}
                        className="font-semibold text-[var(--pd-accent)]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSip(acc.id)}
                        className="font-semibold text-rose-600 dark:text-rose-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Live Background SIP Connection Status Card */}
        {(() => {
          const isBn = settings.language === 'bn';
          const enabledCount = sipAccounts.filter((a) => a.enabled).length;
          const onlineCount =
            isNativeApp && sipRuntimeStatus
              ? sipRuntimeStatus.registeredCount
              : sipAccounts.filter((a) => a.enabled && a.status === 'registered').length;
          const rawStatus =
            isNativeApp && sipRuntimeStatus
              ? sipRuntimeStatus.status
              : onlineCount > 0
                ? 'registered'
                : enabledCount > 0
                  ? 'connecting'
                  : 'stopped';
          const lastRegMs =
            isNativeApp && sipRuntimeStatus && sipRuntimeStatus.lastRegisteredAtMs > 0
              ? sipRuntimeStatus.lastRegisteredAtMs
              : sipAccounts
                  .map((a) => (a.lastRegisteredAt ? Date.parse(a.lastRegisteredAt) : 0))
                  .reduce((max, v) => (v > max ? v : max), 0);
          const lastRegLabel =
            lastRegMs > 0
              ? new Date(lastRegMs).toLocaleString(isBn ? 'bn-BD' : undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  day: '2-digit',
                  month: 'short',
                })
              : isBn
                ? 'এখনো রেজিস্টার হয়নি'
                : 'Not registered yet';
          const lastError =
            isNativeApp && sipRuntimeStatus
              ? sipRuntimeStatus.lastError || ''
              : sipAccounts.find((a) => a.enabled && a.lastError)?.lastError || '';

          const statusText =
            rawStatus === 'registered'
              ? isBn
                ? `রেজিস্টার্ড (${onlineCount}/${enabledCount})`
                : `Registered (${onlineCount}/${enabledCount})`
              : rawStatus === 'failed'
                ? isBn
                  ? 'সংযোগ ব্যর্থ'
                  : 'Connection failed'
                : rawStatus === 'stopped'
                  ? isBn
                    ? 'বন্ধ'
                    : 'Stopped'
                  : isBn
                    ? 'সংযুক্ত হচ্ছে...'
                    : 'Connecting...';

          const statusBadgeClass =
            rawStatus === 'registered'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : rawStatus === 'failed'
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';

          return (
            <div className="rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] bg-[#F8FAFD]/80 dark:bg-[#0B1424]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                    {isBn ? 'SIP কানেকশন স্ট্যাটাস' : 'SIP Connection Status'}
                  </div>
                  <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
                    {isNativeApp
                      ? sipRuntimeStatus?.serviceRunning
                        ? isBn
                          ? 'ব্যাকগ্রাউন্ড ফোরগ্রাউন্ড সার্ভিস চালু আছে'
                          : 'Background foreground service active'
                        : isBn
                          ? 'ব্যাকগ্রাউন্ড সার্ভিস বন্ধ আছে'
                          : 'Background service stopped'
                      : isBn
                        ? 'APK ইনস্টল করলে রিয়েল ফোরগ্রাউন্ড সার্ভিস চালু হবে'
                        : 'Real foreground SIP service runs on the Android APK'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusBadgeClass}`}>
                    {statusText}
                  </span>
                  {isNativeApp && onForceReconnectSip && (
                    <button
                      type="button"
                      onClick={onForceReconnectSip}
                      className="inline-flex items-center gap-1 px-3 h-7 rounded-full bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-[11px] font-semibold"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {isBn ? 'রিকানেক্ট' : 'Reconnect'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#D8E2EE] dark:border-[#1E2E4A] text-xs">
                <div className="rounded-xl px-3 py-2 bg-white/70 dark:bg-[#111D33]/70 border border-[#E2E8F0] dark:border-[#1E2E4A]">
                  <div className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {isBn ? 'সর্বশেষ রেজিস্ট্রেশন সময়' : 'Last Registration Time'}
                  </div>
                  <div className="font-mono font-semibold text-[#0B1526] dark:text-[#F1F5F9] mt-0.5 truncate">
                    {lastRegLabel}
                  </div>
                </div>
                <div className="rounded-xl px-3 py-2 bg-white/70 dark:bg-[#111D33]/70 border border-[#E2E8F0] dark:border-[#1E2E4A]">
                  <div className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {isBn ? 'সর্বশেষ কানেকশন ত্রুটি' : 'Last Connection Error'}
                  </div>
                  <div
                    className={`font-medium mt-0.5 truncate ${
                      lastError
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                    title={lastError || undefined}
                  >
                    {lastError || (isBn ? 'কোনো ত্রুটি নেই' : 'None')}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#52647D] dark:text-[#94A3B8] leading-relaxed">
                {isBn
                  ? 'নোট: সাধারণ IPTSP / Asterisk / FreeSWITCH SIP সার্ভার FCM পুশ সাপোর্ট করে না, তাই কল পেতে ProDialer বাস্তব Foreground Service, NAT Keep-Alive ও Doze Wake Alarm ব্যবহার করে।'
                  : 'Note: Standard IPTSP / Asterisk / FreeSWITCH SIP servers do not support FCM push, so ProDialer uses a real persistent Foreground Service, NAT Keep-Alive, and Doze wake alarms to receive calls reliably.'}
              </p>
            </div>
          );
        })()}

        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <SettingToggle
            label={settings.language === 'bn' ? 'SIP ব্যাকগ্রাউন্ড সার্ভিস' : 'SIP Background Service'}
            description={
              settings.language === 'bn'
                ? 'অ্যাপ বন্ধ বা স্ক্রিন লক থাকলেও SIP রেজিস্ট্রেশন সচল রাখতে Foreground Service চালু রাখে।'
                : 'Keeps a persistent Foreground Service running so incoming SIP calls arrive when the app is closed or screen is off.'
            }
            checked={settings.sipBackgroundService ?? true}
            onChange={(v) => onUpdateSettings({ sipBackgroundService: v })}
          />
          <SettingToggle
            label={settings.language === 'bn' ? 'অটো SIP রেজিস্ট্রেশন' : 'Auto SIP Registration'}
            description={
              settings.language === 'bn'
                ? 'মেয়াদ শেষ হওয়ার আগেই SIP রেজিস্ট্রেশন স্বয়ংক্রিয়ভাবে রিফ্রেশ করে।'
                : 'Automatically refreshes SIP registration before expiry to keep NAT ports open.'
            }
            checked={settings.autoRegistration}
            onChange={(v) => onUpdateSettings({ autoRegistration: v })}
          />
          <SettingToggle
            label={settings.language === 'bn' ? 'অটো রিকানেক্ট' : 'Auto Reconnect'}
            description={
              settings.language === 'bn'
                ? 'Wi-Fi ↔ মোবাইল ডেটা বদলালে বা ইন্টারনেট ফিরলে স্বয়ংক্রিয়ভাবে পুনরায় রেজিস্টার করে।'
                : 'Automatically restores SIP registration on Wi-Fi/mobile handoffs and after internet drops.'
            }
            checked={settings.autoReconnect}
            onChange={(v) => onUpdateSettings({ autoReconnect: v })}
          />
          <SettingToggle
            label={settings.language === 'bn' ? 'ফোন রিস্টার্টে SIP চালু' : 'Start SIP on Phone Boot'}
            description={
              settings.language === 'bn'
                ? 'ফোন রিস্টার্ট হওয়ার পর সংরক্ষিত SIP অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে ব্যাকগ্রাউন্ডে চালু করে।'
                : 'Automatically restarts the background SIP service after device reboot.'
            }
            checked={settings.startSipOnBoot ?? true}
            onChange={(v) => onUpdateSettings({ startSipOnBoot: v })}
          />
          <SettingToggle
            label={settings.language === 'bn' ? 'ব্যাকগ্রাউন্ড কল নোটিফিকেশন' : 'Background Call Notification'}
            description={
              settings.language === 'bn'
                ? 'ব্যাকগ্রাউন্ড বা লক স্ক্রিনে কল এলে ফুল-স্ক্রিন ও Accept/Reject নোটিফিকেশন দেখায়।'
                : 'Shows full-screen incoming call UI and Accept/Reject notification controls while in background.'
            }
            checked={settings.backgroundCallNotification ?? true}
            onChange={(v) => onUpdateSettings({ backgroundCallNotification: v })}
          />
          <SettingToggle
            label="Low internet mode"
            description="Prefer compact low-bitrate audio codecs on slow mobile connections."
            checked={settings.lowInternetMode}
            onChange={(v) => onUpdateSettings({ lowInternetMode: v })}
          />
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9]">
                SIP audio security
              </div>
              <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                Select encrypted SRTP or legacy RTP media negotiation.
              </div>
            </div>
            <select
              value={settings.sipAudioSecurity}
              onChange={(e) =>
                onUpdateSettings({ sipAudioSecurity: e.target.value as SipAudioSecurity })
              }
              className="h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
            >
              <option value="srtp">SRTP / TLS (Encrypted)</option>
              <option value="auto">Auto negotiate</option>
              <option value="legacy">Legacy RTP (Unencrypted)</option>
            </select>
          </div>
          <ActionRow
            icon={<Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            title="SIP diagnostics"
            subtitle="Inspect network, session lock, encryption, and failover readiness"
            onClick={() => setActiveTool('diagnostics')}
          />
          {onOpenBatterySetup && (
            <ActionRow
              icon={<Shield className="w-4 h-4 text-[var(--pd-accent)]" />}
              title={settings.language === 'bn' ? 'ব্যাটারি অপটিমাইজেশন গাইড' : 'Battery Optimization Guide'}
              subtitle={
                settings.language === 'bn'
                  ? 'Autostart, No restrictions ব্যাটারি এবং লক স্ক্রিন পপ-আপ সেটআপ করুন'
                  : 'Configure Autostart, Unrestricted battery, and Lock Screen pop-ups'
              }
              onClick={onOpenBatterySetup}
            />
          )}
        </div>
      </section>

      {/* Privacy & Security */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
            {t.settings.securityPrivacy}
          </h2>
        </div>

        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
          <ActionRow
            icon={<Ban className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
            title="Blocked numbers"
            subtitle={`${blockedNumbers.length} blocked number${blockedNumbers.length === 1 ? '' : 's'}`}
            onClick={() => setActiveTool('blocked')}
          />
          <SettingToggle
            label="Block unknown callers"
            description="Silence incoming calls from numbers not saved in your contacts."
            checked={settings.blockUnknownCallers}
            onChange={(v) => onUpdateSettings({ blockUnknownCallers: v })}
          />
          <SettingToggle
            label="Block private numbers"
            description="Reject hidden or withheld caller ID calls."
            checked={settings.blockPrivateNumbers}
            onChange={(v) => onUpdateSettings({ blockPrivateNumbers: v })}
          />
          <SettingToggle
            label="Block payphones"
            description="Filter out calls flagged as public payphones."
            checked={settings.blockPayphones}
            onChange={(v) => onUpdateSettings({ blockPayphones: v })}
          />
          <div className="py-3.5 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9]">
                  App lock (4-digit PIN)
                </div>
                <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                  Require a PIN before accessing dialer, history, and SIP settings.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.appLockEnabled}
                onChange={(e) => onUpdateSettings({ appLockEnabled: e.target.checked })}
                className="w-5 h-5 mt-0.5 accent-[var(--pd-accent)] shrink-0"
              />
            </div>
            {settings.appLockEnabled && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={settings.appLockPin}
                  onChange={(e) =>
                    onUpdateSettings({
                      appLockPin: e.target.value.replace(/[^0-9]/g, '').slice(0, 4),
                    })
                  }
                  placeholder="4-digit PIN"
                  className="w-28 h-9 px-3 rounded-lg bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono tracking-widest text-center"
                />
                <button
                  type="button"
                  onClick={onLockNow}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Now
                </button>
                {bioAvailable && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (bioEnrolled) {
                        clearBiometricCredential();
                        setBioEnrolled(false);
                      } else {
                        const ok = await enrollBiometricLock();
                        setBioEnrolled(ok);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-semibold border ${
                      bioEnrolled
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0]'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    {bioEnrolled
                      ? settings.language === 'bn'
                        ? 'বায়োমেট্রিক চালু (বন্ধ করুন)'
                        : 'Fingerprint Active'
                      : settings.language === 'bn'
                        ? 'ফিঙ্গারপ্রিন্ট চালু করুন'
                        : 'Enable Fingerprint'}
                  </button>
                )}
              </div>
            )}
          </div>
          <SettingToggle
            label="Android Keystore & log redaction"
            description="AES-256-GCM encryption for SIP passwords and redacted release logs."
            checked={settings.keystoreEncryptionEnabled}
            onChange={(v) =>
              onUpdateSettings({ keystoreEncryptionEnabled: v, redactSensitiveLogs: v })
            }
          />
        </div>
      </section>

      {/* Data & Tools */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
          Data & Tools
        </h2>

        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
          <ActionRow
            icon={<Building2 className="w-4 h-4 text-blue-500" />}
            title={
              settings.language === 'bn'
                ? 'বাংলাদেশ IPTSP ডিরেক্টরি'
                : 'Bangladesh IPTSP Directory'
            }
            subtitle={
              settings.language === 'bn'
                ? `${IPTSP_OPERATORS.length}টি অপারেটর · ${TOTAL_UNIQUE_PREFIXES}টি 096XX প্রিফিক্স · অফলাইন সার্চ`
                : `${IPTSP_OPERATORS.length} operators · ${TOTAL_UNIQUE_PREFIXES} unique 096XX prefixes · offline search`
            }
            onClick={() => setShowIptspDir(true)}
          />
          <ActionRow
            icon={<BarChart3 className="w-4 h-4 text-[var(--pd-accent)]" />}
            title="Call statistics"
            subtitle={`${callHistory.length} recorded calls · view breakdown`}
            onClick={() => setActiveTool('stats')}
          />
          <ActionRow
            icon={<Star className="w-4 h-4 text-amber-500" />}
            title="Speed dial"
            subtitle={`${Object.values(speedDial).filter(Boolean).length} assigned keypad shortcuts (hold 2–9)`}
            onClick={() => setActiveTool('speedDial')}
          />
          <ActionRow
            icon={<ShieldAlert className="w-4 h-4 text-rose-500" />}
            title="Emergency contacts"
            subtitle={`${emergencyContacts.length} quick-dial hotlines`}
            onClick={() => setActiveTool('emergency')}
          />
          <ActionRow
            icon={<FileText className="w-4 h-4 text-[#52647D] dark:text-[#94A3B8]" />}
            title="Open-source licences"
            subtitle="Third-party libraries and notices"
            onClick={() => setActiveTool('licences')}
          />
        </div>

        <div className="pt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportContactsVcf}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export VCF
          </button>

          <input
            ref={vcfInputRef}
            type="file"
            accept=".vcf,text/vcard"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportContactsVcf(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => vcfInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import VCF
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.settings.exportBackup}
          </button>

          {onExportEncryptedBackup && (
            <button
              type="button"
              onClick={() => setEncModal({ mode: 'export', passphrase: '' })}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              {settings.language === 'bn' ? 'এনক্রিপ্টেড ব্যাকআপ' : 'Encrypted Backup (SIP)'}
            </button>
          )}

          <input
            ref={backupInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const raw = await file.text();
                if (raw.includes('PRODIALER_AES_GCM_V1')) {
                  setEncModal({ mode: 'import', file, passphrase: '' });
                  return;
                }
              } catch {
                // Fall through to standard handler
              }
              onImportBackup(file);
            }}
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] text-xs font-semibold whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {t.settings.importBackup}
          </button>

          <button
            type="button"
            onClick={onResetAllData}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>
      </section>

      {/* App Updates Section */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--pd-accent)]/12 text-[var(--pd-accent)] flex items-center justify-center shrink-0">
              <ArrowDownCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] leading-tight">
                {settings.language === 'bn' ? 'অ্যাপ আপডেট' : 'App Updates'}
              </h2>
              <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
                {settings.language === 'bn'
                  ? 'GitHub Releases থেকে স্বয়ংক্রিয় আপডেট ও SHA-256 যাচাই'
                  : 'Automatic updates via GitHub Releases with SHA-256 check'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={checkingUpdates}
              onClick={onCheckForUpdates}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
              {checkingUpdates
                ? settings.language === 'bn'
                  ? 'চেক হচ্ছে...'
                  : 'Checking...'
                : settings.language === 'bn'
                ? 'এখনই চেক করুন'
                : 'Check Now'}
            </button>

            {updateAvailable && (
              <button
                type="button"
                onClick={() => (appUpdate ? appUpdate.openDialog() : onApplyUpdate())}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {appUpdate?.downloadState === 'ready'
                  ? settings.language === 'bn'
                    ? 'ইনস্টল করুন'
                    : 'Install Update'
                  : settings.language === 'bn'
                  ? 'আপডেট দেখুন'
                  : 'Update Now'}
              </button>
            )}
          </div>
        </div>

        {/* Version Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F4F7FB]/80 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
              {settings.language === 'bn' ? 'বর্তমান ভার্সন' : 'Current Version'}
            </div>
            <div className="text-sm font-mono font-bold text-[#0B1526] dark:text-[#F1F5F9] mt-0.5">
              v{appUpdate?.currentVersionName || '1.0.0'}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F4F7FB]/80 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
              {settings.language === 'bn' ? 'সর্বশেষ ভার্সন' : 'Latest Version'}
            </div>
            <div
              className={`text-sm font-mono font-bold mt-0.5 ${
                updateAvailable
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-[#0B1526] dark:text-[#F1F5F9]'
              }`}
            >
              {appUpdate?.latestVersionName
                ? `v${appUpdate.latestVersionName}`
                : appUpdate?.latestTag || '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F4F7FB]/80 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
              {settings.language === 'bn' ? 'সর্বশেষ চেক' : 'Last Checked'}
            </div>
            <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9] mt-0.5 truncate">
              {lastCheckedAt || (settings.language === 'bn' ? 'এখনো চেক হয়নি' : 'Not checked yet')}
            </div>
          </div>
        </div>

        {/* Status / Live Download Strip */}
        {(updateStatusText ||
          appUpdate?.downloadState === 'downloading' ||
          appUpdate?.downloadState === 'paused' ||
          appUpdate?.downloadState === 'ready') && (
          <div className="rounded-2xl bg-[var(--pd-accent)]/8 dark:bg-[var(--pd-accent)]/15 border border-[var(--pd-accent)]/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B1526] dark:text-[#E2E8F0]">
            <span className="inline-flex items-center gap-2 min-w-0">
              {appUpdate?.downloadState === 'ready' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[var(--pd-accent)] shrink-0" />
              )}
              <span className="truncate">
                {appUpdate?.downloadState === 'downloading'
                  ? `${settings.language === 'bn' ? 'ডাউনলোড হচ্ছে' : 'Downloading'} ${Math.round(
                      appUpdate.percent
                    )}% · ${formatBytes(appUpdate.speedBps)}/s`
                  : appUpdate?.downloadState === 'paused'
                  ? `${settings.language === 'bn' ? 'ডাউনলোড বিরতিতে' : 'Download paused'} (${Math.round(
                      appUpdate.percent
                    )}%)`
                  : updateStatusText || (settings.language === 'bn' ? 'সর্বশেষ ভার্সনে আছেন' : 'Up to date')}
              </span>
            </span>
            {appUpdate &&
              (appUpdate.downloadState === 'downloading' ||
                appUpdate.downloadState === 'paused' ||
                appUpdate.downloadState === 'ready') && (
                <button
                  type="button"
                  onClick={appUpdate.openDialog}
                  className="text-[11px] font-bold text-[var(--pd-accent)] hover:underline whitespace-nowrap"
                >
                  {settings.language === 'bn' ? 'বিস্তারিত দেখুন' : 'View Progress'}
                </button>
              )}
          </div>
        )}

        {/* Update Preferences Toggles */}
        <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <SettingToggle
            label={
              settings.language === 'bn'
                ? 'স্বয়ংক্রিয় আপডেট চেক'
                : 'Automatic Update Check'
            }
            description={
              settings.language === 'bn'
                ? 'অ্যাপ চালু হলে এবং প্রতি ৬ ঘণ্টায় ব্যাকগ্রাউন্ডে নতুন ভার্সন চেক করবে।'
                : 'Check on launch and periodically in the background (battery-aware).'
            }
            checked={appUpdate?.autoCheck ?? true}
            onChange={(value) => void appUpdate?.updatePreferences({ autoCheck: value })}
          />

          <SettingToggle
            label={
              settings.language === 'bn'
                ? 'Wi-Fi-এ স্বয়ংক্রিয় ডাউনলোড'
                : 'Auto Download on Wi-Fi'
            }
            description={
              settings.language === 'bn'
                ? 'নতুন আপডেট পেলে শুধু Wi-Fi সংযোগে APK ডাউনলোড করবে (ইনস্টল সবসময় আপনার অনুমতিতে)।'
                : 'Download APK automatically only on Wi-Fi. Installation always asks first.'
            }
            checked={appUpdate?.autoDownloadWifi ?? false}
            onChange={(value) =>
              void appUpdate?.updatePreferences({ autoDownloadWifi: value })
            }
          />

          <SettingToggle
            label={
              settings.language === 'bn'
                ? 'মোবাইল ডেটায় ডাউনলোড অনুমতি'
                : 'Download over Mobile Data'
            }
            description={
              settings.language === 'bn'
                ? 'বন্ধ থাকলে শুধু Wi-Fi ব্যবহার করে ম্যানুয়াল ডাউনলোড অনুমোদিত হবে।'
                : 'When off, manual APK downloads require a Wi-Fi connection.'
            }
            checked={appUpdate?.allowMobileData ?? true}
            onChange={(value) =>
              void appUpdate?.updatePreferences({ allowMobileData: value })
            }
          />
        </div>
      </section>

      {/* About & Development */}
      <section className="pd-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="ProDialer"
              className="w-9 h-9 rounded-xl object-cover border border-[#D8E2EE] dark:border-[#1E2E4A]"
            />
            <div>
              <h2 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] leading-tight">
                {t.settings.about}
              </h2>
              <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8]">
                com.prodialer · v{appUpdate?.currentVersionName || '1.0.0'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
          <div className="space-y-1">
            <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">Development</div>
            <div className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
              Khandaker Sabbir Hossain
            </div>
            <a
              href="https://www.khandakersabbir.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pd-accent)] hover:underline break-all"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>www.khandakersabbir.com</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">App Website</div>
            <a
              href="https://prodialer.ai.studio"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--pd-accent)] hover:underline break-all"
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>https://prodialer.ai.studio</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52647D] dark:text-[#94A3B8] pt-1 font-mono tabular-nums">
          <span>Min SDK 26 · Target SDK 35</span>
          <span aria-hidden="true">·</span>
          <span>Kotlin 2.0.21 · AGP 8.9.2</span>
          <span aria-hidden="true">·</span>
          <span>Compose BOM 2025.02.00</span>
        </div>
      </section>

      <SettingsToolsModals
        activeModal={activeTool}
        onClose={() => setActiveTool(null)}
        callHistory={callHistory}
        contacts={contacts}
        sipAccounts={sipAccounts}
        routingRules={routingRules}
        settings={settings}
        blockedNumbers={blockedNumbers}
        speedDial={speedDial}
        emergencyContacts={emergencyContacts}
        onAddBlocked={onAddBlocked}
        onRemoveBlocked={onRemoveBlocked}
        onUpdateSpeedDial={onUpdateSpeedDial}
        onAddEmergency={onAddEmergency}
        onRemoveEmergency={onRemoveEmergency}
        onPlaceCall={onPlaceCall}
      />

      <SipAccountModal
        open={showSipModal}
        editing={editingSip}
        nextPriority={sipAccounts.length + 1}
        onClose={() => {
          setShowSipModal(false);
          setEditingSip(null);
        }}
        onSaveDraft={onAddSip}
        onUpdateAccount={onUpdateSip}
      />

      <IptspDirectoryModal
        open={showIptspDir}
        lang={settings.language}
        onClose={() => setShowIptspDir(false)}
        onDialNumber={(num) => onPlaceCall(num, settings.defaultAccountId || 'ask')}
      />

      {encModal && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Encrypted Backup Passphrase"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {encModal.mode === 'export'
                  ? settings.language === 'bn'
                    ? 'এনক্রিপ্টেড ব্যাকআপ তৈরি করুন'
                    : 'Encrypt Backup (AES-256-GCM)'
                  : settings.language === 'bn'
                    ? 'ব্যাকআপ ডিক্রিপ্ট করুন'
                    : 'Unlock Encrypted Backup'}
              </h3>
              <button
                type="button"
                onClick={() => setEncModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#52647D] dark:text-[#94A3B8]">
              {encModal.mode === 'export'
                ? settings.language === 'bn'
                  ? 'SIP পাসওয়ার্ডসহ সম্পূর্ণ ব্যাকআপ সুরক্ষিত রাখতে একটি শক্তিশালী পাসফ্রেজ দিন (কমপক্ষে ৬ অক্ষর)।'
                  : 'Enter a passphrase (min 6 chars) to encrypt all settings & SIP passwords with AES-256-GCM.'
                : settings.language === 'bn'
                  ? 'এই এনক্রিপ্টেড ব্যাকআপ রিস্টোর করতে পাসফ্রেজটি লিখুন।'
                  : 'Enter the passphrase used when this encrypted backup was exported.'}
            </p>
            <input
              type="password"
              value={encModal.passphrase}
              onChange={(e) => setEncModal({ ...encModal, passphrase: e.target.value })}
              placeholder={settings.language === 'bn' ? 'পাসফ্রেজ লিখুন' : 'Passphrase'}
              className="pd-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0B1220] dark:text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEncModal(null)}
                className="px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={encModal.passphrase.length < 6}
                onClick={async () => {
                  const current = encModal;
                  setEncModal(null);
                  if (current.mode === 'export' && onExportEncryptedBackup) {
                    await onExportEncryptedBackup(current.passphrase);
                  } else if (current.mode === 'import' && current.file) {
                    onImportBackup(current.file, current.passphrase);
                  }
                }}
                className="pd-glass-btn-primary px-5 h-10 rounded-xl text-white text-xs font-semibold disabled:opacity-45"
              >
                {encModal.mode === 'export'
                  ? settings.language === 'bn'
                    ? 'এক্সপোর্ট করুন'
                    : 'Export Encrypted'
                  : settings.language === 'bn'
                    ? 'রিস্টোর করুন'
                    : 'Decrypt & Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="py-3.5 flex items-start justify-between gap-4 cursor-pointer">
      <div>
        <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9]">{label}</div>
        <div className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">{description}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 mt-0.5 accent-[var(--pd-accent)] shrink-0"
      />
    </label>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F7FB]/70 dark:hover:bg-[#111D33]/50 -mx-2 px-2 rounded-xl transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9] truncate">
            {title}
          </div>
          <div className="text-xs text-[#52647D] dark:text-[#94A3B8] truncate">{subtitle}</div>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
    </button>
  );
}
