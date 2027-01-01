export type MainTab = 'dashboard' | 'dialer' | 'contacts' | 'history' | 'sip' | 'settings';
export type ExtendedView = MainTab | 'sms' | 'blueprint';

export type ThemeMode = 'system' | 'dark' | 'light';
export type AccentTheme =
  | 'ocean'
  | 'emerald'
  | 'violet'
  | 'sunset'
  | 'rose'
  | 'teal'
  | 'graphite';
export type AppLanguage = 'en' | 'bn';

export type TransportProtocol = 'UDP' | 'TCP' | 'TLS';
export type SipAudioSecurity = 'srtp' | 'legacy' | 'auto';
export type CallerIdMode = 'saved' | 'history' | 'minimal';

export type SipCallMode = 'both' | 'incoming_only' | 'outgoing_only';

export type SipRegistrationStatus =
  | 'registered'
  | 'registering'
  | 'unregistered'
  | 'failed'
  | 'connecting';

export type CallType = 'incoming' | 'outgoing' | 'missed' | 'rejected';

export type RingtoneId = 'system' | 'classic' | 'modern' | 'pulse' | 'digital';

export interface SimAccount {
  id: 'sim-1' | 'sim-2';
  slot: 1 | 2;
  label: string;
  carrier: string;
  number: string;
  enabled: boolean;
  signalStrength: 0 | 1 | 2 | 3 | 4;
}

export interface SipAccount {
  id: string;
  shortLabel: string;
  name: string;
  username: string;
  authUsername?: string;
  password: string;
  domain: string;
  serverProxy: string;
  port: number;
  transport: TransportProtocol;
  stunServer: string;
  turnServer?: string;
  turnUsername?: string;
  turnPassword?: string;
  backupProxy: string;
  enabled: boolean;
  priority: number;
  status: SipRegistrationStatus;
  callMode?: SipCallMode;
  latencyMs?: number | null;
  sessionId: string | null;
  lastRegisteredAt: string | null;
  lastError: string | null;
  supportsSms: boolean;
}

export interface RoutingRules {
  primarySipId: string;
  secondarySipId: string;
  backupSipId: string;
  autoFailover: boolean;
  forwardWhenOffline: boolean;
  forwardNumber: string;
  healthCheckIntervalSec: number;
  preventDuplicateRegistration: boolean;
  recoverOnReconnect: boolean;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  secondaryPhone?: string;
  company?: string;
  role?: string;
  email?: string;
  notes?: string;
  favorite: boolean;
  syncedFromDevice: boolean;
  createdAt: string;
}

export interface CallRecord {
  id: string;
  contactId?: string;
  callerName: string;
  phoneNumber: string;
  type: CallType;
  timestamp: string;
  durationSec: number;
  ringDurationSec?: number;
  accountId: string;
  accountLabel: string;
  accountKind: 'sim' | 'sip';
  carrierName?: string;
  failoverNote?: string;
  rtpTxPackets?: number;
  rtpRxPackets?: number;
  audioState?: string;
  audioCodec?: string;
  natMode?: string;
  algDetected?: boolean;
  audioFailureReason?: string;
  audioRoute?: string;
  rtpRemoteEndpoint?: string;
}

export interface BlockedNumber {
  id: string;
  number: string;
  label?: string;
  addedAt: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  number: string;
  category: string;
}

export type SpeedDialMap = Record<string, string>;

export interface SmsMessage {
  id: string;
  threadId: string;
  direction: 'incoming' | 'outgoing';
  body: string;
  timestamp: string;
  accountId: string;
  accountLabel: string;
  status: 'sent' | 'delivered' | 'received' | 'failed';
}

export interface SmsThread {
  id: string;
  contactId?: string;
  contactName: string;
  phoneNumber: string;
  unreadCount: number;
  lastMessageAt: string;
  messages: SmsMessage[];
}

export interface ActiveCall {
  id: string;
  direction: 'incoming' | 'outgoing';
  phase: 'ringing' | 'connecting' | 'active';
  callerName: string;
  phoneNumber: string;
  contactId?: string;
  accountId: string;
  accountLabel: string;
  accountKind: 'sim' | 'sip';
  failoverPath?: string[];
  ringStartedAt: number;
  startedAt: number | null;
  muted: boolean;
  speaker: boolean;
  hold: boolean;
  bluetooth: boolean;
  bluetoothAvailable?: boolean;
  recording: boolean;
  isNativeCall?: boolean;
  rtpTxPackets?: number;
  rtpRxPackets?: number;
  audioState?: string;
  audioCodec?: string;
  natMode?: string;
  algDetected?: boolean;
  audioFailureReason?: string;
  audioRoute?: string;
  rtpLocalEndpoint?: string;
  rtpRemoteEndpoint?: string;
  micReady?: boolean;
  speakerReady?: boolean;
}

export interface AppSettings {
  defaultAccountId: string;
  defaultSimId: 'sim-1' | 'sim-2' | 'ask';
  defaultSipId: string;
  autoRegistration: boolean;
  autoReconnect: boolean;
  sipBackgroundService: boolean;
  startSipOnBoot: boolean;
  backgroundCallNotification: boolean;
  sipRegistrationIntervalSec: 60 | 120 | 300 | 600;
  backgroundPush: boolean;
  sipAudioSecurity: SipAudioSecurity;
  lowInternetMode: boolean;
  callRecordingEnabled: boolean;
  recordingFolder: string;
  callingCountryCode: string;
  callingCountryName: string;
  voicemailNumber: string;
  vibrateOnKeypress: boolean;
  ringTimerEnabled: boolean;
  callTimerEnabled: boolean;
  callerIdMode: CallerIdMode;
  blockUnknownCallers: boolean;
  blockPrivateNumbers: boolean;
  blockPayphones: boolean;
  appLockEnabled: boolean;
  appLockPin: string;
  ringtone: RingtoneId;
  customRingtoneUri?: string;
  customRingtoneName?: string;
  dtmfTones: boolean;
  incomingCallFullScreen: boolean;
  missedCallNotification: boolean;
  smsNotification: boolean;
  redactSensitiveLogs: boolean;
  keystoreEncryptionEnabled: boolean;
  theme: ThemeMode;
  accentTheme: AccentTheme;
  pureBlackOled: boolean;
  language: AppLanguage;
}

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

export interface CallReminder {
  id: string;
  phoneNumber: string;
  callerName: string;
  note: string;
  dueAt: string;
  done: boolean;
  createdAt: string;
}

export interface SipEventLog {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  source: 'sip' | 'network' | 'audio' | 'security' | 'system';
  accountName?: string;
  message: string;
}

export interface NetworkEvent {
  id: string;
  timestamp: string;
  connected: boolean;
  type: string;
  detail: string;
}

export interface NetworkSnapshot {
  connected: boolean;
  validated?: boolean;
  type: 'wifi' | 'cellular' | 'ethernet' | 'vpn' | 'other' | 'none' | string;
  metered?: boolean;
  downlinkMbps?: number;
  rttMs?: number;
  source: 'native' | 'browser';
}
