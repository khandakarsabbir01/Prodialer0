import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ClipboardPaste,
  Delete,
  MessageSquare,
  Phone,
  PhoneIncoming,
  Search,
  Star,
  Trash2,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';
import type {
  CallRecord,
  Contact,
  SimAccount,
  SipAccount,
  SpeedDialMap,
} from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { playDtmfTone } from '../utils/audio';
import {
  COUNTRY_CODES,
  formatDuration,
  formatTimeShort,
  getInitials,
  normalizePhone,
  toT9Digits,
  triggerHaptic,
} from '../utils/format';
import {
  detectBangladeshOperator,
  detectCountryFromNumber,
  phonesMatchExact,
  toComparableDigits,
} from '../data/countryCodes';
import { isNativeAndroid, nativeReadClipboard } from '../utils/nativeBridge';
import {
  detectIptspFromNumber,
  getOperatorBadgeGradient,
  getOperatorMonogram,
} from '../utils/bdIptspMatcher';

interface DialerViewProps {
  t: Translations;
  lang: 'en' | 'bn';
  dialNumber: string;
  onDialNumberChange: (value: string) => void;
  selectedAccountId: string;
  onSelectAccount: (accountId: string) => void;
  defaultSimId: 'sim-1' | 'sim-2' | 'ask';
  onUpdateDefaultSim: (value: 'sim-1' | 'sim-2' | 'ask') => void;
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  defaultSipId: string;
  contacts: Contact[];
  callHistory: CallRecord[];
  speedDial: SpeedDialMap;
  callingCountryCode: string;
  onUpdateCountry: (code: string, name: string) => void;
  voicemailNumber: string;
  vibrateOnKeypress: boolean;
  dtmfEnabled: boolean;
  onPlaceCall: (number: string, accountId: string, contact?: Contact) => void;
  onSimulateIncoming: () => void;
  onOpenSms: (number: string, contact?: Contact) => void;
  onQuickAddContact: (phone: string) => void;
  onOpenSipSettings: () => void;
  onNotify?: (text: string, kind?: 'info' | 'success' | 'warning' | 'error') => void;
}

const KEYPAD_KEYS = [
  { digit: '1', sub: '' },
  { digit: '2', sub: 'ABC' },
  { digit: '3', sub: 'DEF' },
  { digit: '4', sub: 'GHI' },
  { digit: '5', sub: 'JKL' },
  { digit: '6', sub: 'MNO' },
  { digit: '7', sub: 'PQRS' },
  { digit: '8', sub: 'TUV' },
  { digit: '9', sub: 'WXYZ' },
  { digit: '*', sub: '' },
  { digit: '0', sub: '+' },
  { digit: '#', sub: '' },
];

export function DialerView({
  t,
  lang,
  dialNumber,
  onDialNumberChange,
  onSelectAccount,
  defaultSimId,
  onUpdateDefaultSim,
  simAccounts,
  sipAccounts,
  defaultSipId,
  contacts,
  callHistory,
  speedDial,
  callingCountryCode,
  onUpdateCountry,
  voicemailNumber,
  vibrateOnKeypress,
  dtmfEnabled,
  onPlaceCall,
  onSimulateIncoming,
  onOpenSms,
  onQuickAddContact,
  onOpenSipSettings,
  onNotify,
}: DialerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [clipboardText, setClipboardText] = useState<string>('');
  const [showSimPicker, setShowSimPicker] = useState(false);
  const [showSipPicker, setShowSipPicker] = useState(false);
  const [showSimDropdown, setShowSimDropdown] = useState(false);
  const [rememberDefaultSim, setRememberDefaultSim] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialNumberRef = useRef<string>(dialNumber);
  dialNumberRef.current = dialNumber;

  const longPressTimer = useRef<number | null>(null);
  const keyHoldTimer = useRef<number | null>(null);
  const didLongPressKey = useRef(false);
  const backspaceDownRef = useRef(false);
  const didLongPressBackspaceRef = useRef(false);
  const skipNextBackspaceClickRef = useRef(false);
  const skipNextClearClickRef = useRef(false);

  const applyDialNumber = (next: string) => {
    dialNumberRef.current = next;
    onDialNumberChange(next);
  };

  useEffect(() => {
    return () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      if (keyHoldTimer.current) window.clearTimeout(keyHoldTimer.current);
    };
  }, []);

  // Opportunistically read clipboard on mount for the Paste chip
  useEffect(() => {
    const readClip = async () => {
      try {
        let text = '';
        if (isNativeAndroid()) {
          text = await nativeReadClipboard();
        }
        if (!text && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
          text = (await navigator.clipboard.readText()).trim();
        }
        if (text && /[0-9+]/.test(text) && text.length <= 40) {
          const cleaned = text.replace(/[^0-9+*#]/g, '');
          setClipboardText(cleaned || text.slice(0, 24));
        }
      } catch {
        // Clipboard permission not granted until tapped
      }
    };
    void readClip();
  }, []);

  const enabledSims = useMemo(() => simAccounts.filter((s) => s.enabled), [simAccounts]);

  const enabledSips = useMemo(() => sipAccounts.filter((s) => s.enabled), [sipAccounts]);

  const registeredSipCount = useMemo(
    () => enabledSips.filter((s) => s.status === 'registered').length,
    [enabledSips]
  );

  const downSipCount = useMemo(
    () => enabledSips.filter((s) => s.status === 'failed').length,
    [enabledSips]
  );

  const checkingSipCount = useMemo(
    () =>
      enabledSips.filter(
        (s) => s.status === 'connecting' || s.status === 'registering'
      ).length,
    [enabledSips]
  );

  const outgoingSips = useMemo(
    () => enabledSips.filter((s) => s.callMode !== 'incoming_only'),
    [enabledSips]
  );

  const preferredSip = useMemo(() => {
    const defReg = outgoingSips.find(
      (s) => s.id === defaultSipId && s.status === 'registered'
    );
    if (defReg) return defReg;
    return (
      outgoingSips.find((s) => s.status === 'registered') ??
      outgoingSips[0] ??
      null
    );
  }, [outgoingSips, defaultSipId]);

  const matchingContacts = useMemo(() => {
    const q = (dialNumber || searchQuery).trim();
    if (!q) return contacts.filter((c) => c.favorite).slice(0, 6);
    const digitsOnly = normalizePhone(q);
    const compDigits = toComparableDigits(q);
    const lower = q.toLowerCase();
    return contacts
      .filter((c) => {
        const phoneClean = normalizePhone(c.phone);
        const phoneComp = toComparableDigits(c.phone);
        const nameLower = c.name.toLowerCase();
        const t9Name = toT9Digits(c.name);
        return (
          nameLower.includes(lower) ||
          (c.company?.toLowerCase().includes(lower) ?? false) ||
          (digitsOnly.length > 0 && phoneClean.includes(digitsOnly)) ||
          (compDigits.length >= 2 && phoneComp.includes(compDigits)) ||
          (digitsOnly.length > 0 && t9Name.includes(digitsOnly))
        );
      })
      .slice(0, 6);
  }, [contacts, dialNumber, searchQuery]);

  const recentCalls = useMemo(() => callHistory.slice(0, 4), [callHistory]);

  const exactContactMatch = useMemo(() => {
    if (!dialNumber.trim()) return undefined;
    return contacts.find((c) => phonesMatchExact(c.phone, dialNumber));
  }, [contacts, dialNumber]);

  // Auto-detect Bangladesh mobile SIM, IP telephony (096xx), PSTN landline, or hotline
  const detectedOperator = useMemo(
    () => detectBangladeshOperator(dialNumber),
    [dialNumber]
  );

  // Rich Bangladesh IPTSP identification (supports +880, 880, 096xx)
  const iptspMatch = useMemo(
    () => detectIptspFromNumber(dialNumber),
    [dialNumber]
  );

  // Auto-detect worldwide country code when user types +... or 00...
  const detectedCountry = useMemo(
    () => detectCountryFromNumber(dialNumber),
    [dialNumber]
  );

  useEffect(() => {
    if (detectedCountry && detectedCountry.code !== callingCountryCode) {
      onUpdateCountry(detectedCountry.code, detectedCountry.name);
    }
  }, [detectedCountry, callingCountryCode, onUpdateCountry]);

  const activeCountry = useMemo(
    () =>
      detectedCountry ??
      COUNTRY_CODES.find((c) => c.code === callingCountryCode) ??
      COUNTRY_CODES[0],
    [detectedCountry, callingCountryCode]
  );

  const pressDigit = (digit: string) => {
    if (dtmfEnabled) playDtmfTone(digit);
    if (vibrateOnKeypress) triggerHaptic(14);
    applyDialNumber(dialNumberRef.current + digit);
  };

  const handleKeyDown = (digit: string) => {
    didLongPressKey.current = false;
    keyHoldTimer.current = window.setTimeout(() => {
      didLongPressKey.current = true;
      if (vibrateOnKeypress) triggerHaptic(28);
      if (digit === '0') {
        applyDialNumber(dialNumberRef.current + '+');
      } else if (digit === '1' && voicemailNumber) {
        onPlaceCall(
          voicemailNumber,
          defaultSimId === 'ask' ? 'ask' : enabledSims.find((s) => s.id === defaultSimId)?.id ?? 'none'
        );
      } else if (speedDial[digit]) {
        const contact = contacts.find((c) => c.id === speedDial[digit]);
        if (contact) {
          onPlaceCall(
            contact.phone,
            defaultSimId === 'ask' ? 'ask' : enabledSims.find((s) => s.id === defaultSimId)?.id ?? 'none',
            contact
          );
        }
      }
    }, 480);
  };

  const handleKeyUp = (digit: string) => {
    if (keyHoldTimer.current) {
      window.clearTimeout(keyHoldTimer.current);
      keyHoldTimer.current = null;
    }
    if (!didLongPressKey.current) {
      pressDigit(digit);
    }
  };

  const deleteOneDigit = () => {
    const current = dialNumberRef.current;
    if (!current.length) return;
    if (vibrateOnKeypress) triggerHaptic(10);

    const input = inputRef.current;
    const isFocused = typeof document !== 'undefined' && document.activeElement === input;
    if (input && isFocused) {
      const start = input.selectionStart ?? current.length;
      const end = input.selectionEnd ?? current.length;
      if (start !== end) {
        const next = current.slice(0, start) + current.slice(end);
        applyDialNumber(next);
        window.requestAnimationFrame(() => {
          input.setSelectionRange(start, start);
        });
        return;
      }
      if (start > 0 && start < current.length) {
        const next = current.slice(0, start - 1) + current.slice(start);
        applyDialNumber(next);
        window.requestAnimationFrame(() => {
          input.setSelectionRange(start - 1, start - 1);
        });
        return;
      }
    }

    applyDialNumber(current.slice(0, -1));
  };

  const clearAllDigits = () => {
    if (!dialNumberRef.current.length) return;
    if (vibrateOnKeypress) triggerHaptic(24);
    applyDialNumber('');
  };

  const handleBackspacePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    backspaceDownRef.current = true;
    didLongPressBackspaceRef.current = false;
    skipNextBackspaceClickRef.current = false;
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      didLongPressBackspaceRef.current = true;
      longPressTimer.current = null;
      clearAllDigits();
    }, 520);
  };

  const handleBackspacePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    const wasDown = backspaceDownRef.current;
    backspaceDownRef.current = false;
    if (wasDown && !didLongPressBackspaceRef.current) {
      skipNextBackspaceClickRef.current = true;
      deleteOneDigit();
    } else if (didLongPressBackspaceRef.current) {
      skipNextBackspaceClickRef.current = true;
    }
  };

  const handleBackspaceCancel = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    backspaceDownRef.current = false;
  };

  const handleBackspaceClick = () => {
    if (skipNextBackspaceClickRef.current) {
      skipNextBackspaceClickRef.current = false;
      return;
    }
    if (didLongPressBackspaceRef.current) {
      didLongPressBackspaceRef.current = false;
      return;
    }
    deleteOneDigit();
  };

  const handleClearPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    skipNextClearClickRef.current = false;
  };

  const handleClearPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    skipNextClearClickRef.current = true;
    clearAllDigits();
  };

  const handleClearClick = () => {
    if (skipNextClearClickRef.current) {
      skipNextClearClickRef.current = false;
      return;
    }
    clearAllDigits();
  };

  const handlePaste = async () => {
    let raw = '';
    try {
      if (isNativeAndroid()) {
        raw = await nativeReadClipboard();
      }
      if (!raw && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        raw = (await navigator.clipboard.readText()).trim();
      }
    } catch {
      // Fall back to cached clipboard text if available
    }
    const candidate = (raw || clipboardText || '').trim();
    if (!candidate) {
      onNotify?.('Clipboard is empty — copy a phone number first.', 'warning');
      return;
    }
    const cleaned = candidate.replace(/[^0-9+*#]/g, '');
    const finalVal = cleaned || candidate;
    setClipboardText(finalVal);
    applyDialNumber(finalVal);
    if (vibrateOnKeypress) triggerHaptic(14);
  };

  const triggerSimCall = () => {
    const target = dialNumber.trim();
    if (!target) {
      if (recentCalls[0]) {
        onDialNumberChange(recentCalls[0].phoneNumber);
      }
      return;
    }

    if (defaultSimId === 'ask' && enabledSims.length > 1) {
      setRememberDefaultSim(false);
      setShowSimPicker(true);
      return;
    }
    const chosenSim =
      enabledSims.find((s) => s.id === defaultSimId) ?? enabledSims[0];
    onSelectAccount(chosenSim?.id ?? 'sim-1');
    onPlaceCall(target, chosenSim?.id ?? 'sim-1', exactContactMatch);
  };

  const triggerSipCall = () => {
    const target = dialNumber.trim();
    if (!target) {
      if (recentCalls[0]) {
        onDialNumberChange(recentCalls[0].phoneNumber);
      }
      return;
    }
    if (outgoingSips.length === 0) {
      onOpenSipSettings();
      return;
    }
    if (outgoingSips.length > 1) {
      setShowSipPicker(true);
      return;
    }
    const chosen = preferredSip ?? outgoingSips[0];
    onSelectAccount(chosen.id);
    onPlaceCall(target, chosen.id, exactContactMatch);
  };

  const currentSimLabel =
    defaultSimId === 'ask'
      ? `Ask every time · ${enabledSims.length} SIMs`
      : (() => {
          const match = enabledSims.find((s) => s.id === defaultSimId);
          return match ? `${match.label} · ${match.carrier}` : 'SIM 1';
        })();

  const callButtonSub =
    defaultSimId === 'ask' && enabledSims.length > 1
      ? 'Pick SIM'
      : enabledSims.find((s) => s.id === defaultSimId)?.label ?? 'SIM 1';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Dialer Column: on mobile, number sits comfortably above and keypad sits low near the bottom nav */}
      <section className="lg:col-span-5 xl:col-span-5 w-full max-w-md mx-auto flex flex-col items-center min-h-[calc(100dvh-52px-76px-12px)] lg:min-h-0 justify-end lg:justify-start pb-1 lg:pb-0">
        {/* Flexible Upper Display Area: Large Centered Number + Operator + Floating Saved Contacts */}
        <div className="w-full flex-1 flex flex-col items-center justify-center text-center pt-2 pb-3 px-2 min-h-[112px]">
          <input
            ref={inputRef}
            type="tel"
            value={dialNumber}
            onChange={(e) => applyDialNumber(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                triggerSimCall();
              }
            }}
            placeholder="Enter Number"
            aria-label="Phone number"
            className="w-full bg-transparent text-center text-[31px] sm:text-[35px] font-bold tracking-tight text-[#0B1220] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#AAB7CC]/50 focus:outline-none focus:ring-0 tabular-nums"
          />

          {/* Live Operator & Exact Saved Contact Floating Banner */}
          <div className="min-h-[26px] flex flex-wrap items-center justify-center gap-1.5 mt-1">
            {detectedOperator && iptspMatch.status === 'none' && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${detectedOperator.colorClass}`}
              >
                {detectedOperator.name}
              </span>
            )}
            {exactContactMatch && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--pd-accent)]/12 text-[var(--pd-accent)] text-[11px] font-bold truncate max-w-[260px]">
                <span className="w-4 h-4 rounded-full bg-[var(--pd-accent)] text-white text-[9px] flex items-center justify-center shrink-0">
                  {getInitials(exactContactMatch.name)}
                </span>
                <span className="truncate">
                  {exactContactMatch.name}
                  {exactContactMatch.company ? ` · ${exactContactMatch.company}` : ''}
                </span>
              </span>
            )}
          </div>

          {/* Rich Bangladesh IPTSP Operator Information Card */}
          {iptspMatch.status !== 'none' && (
            <div className="pd-glass pd-animate-in mt-2 w-full max-w-[340px] rounded-2xl p-3 text-left border border-blue-500/25 dark:border-blue-400/20">
              <div className="flex items-start gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${
                    iptspMatch.status === 'matched' && iptspMatch.operator
                      ? getOperatorBadgeGradient(iptspMatch.operator.companyId)
                      : iptspMatch.status === 'ambiguous'
                      ? 'from-amber-500 to-orange-500'
                      : 'from-slate-500 to-slate-600'
                  } text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-sm`}
                >
                  {iptspMatch.status === 'matched' && iptspMatch.operator ? (
                    getOperatorMonogram(iptspMatch.operator.companyName)
                  ) : (
                    <AlertTriangle className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1526] dark:text-white truncate">
                      {iptspMatch.status === 'matched' && iptspMatch.operator
                        ? iptspMatch.operator.companyName
                        : iptspMatch.status === 'ambiguous'
                        ? lang === 'bn'
                          ? 'একাধিক অপারেটর (অস্পষ্ট)'
                          : 'Ambiguous Operator'
                        : lang === 'bn'
                        ? 'অজানা অপারেটর'
                        : 'Unknown Operator'}
                    </span>
                    {iptspMatch.matchedPrefix && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[var(--pd-accent)]/12 text-[var(--pd-accent)] dark:text-blue-300 font-mono text-[10px] font-bold shrink-0">
                        {iptspMatch.matchedPrefix}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8] truncate">
                    {iptspMatch.status === 'matched' && iptspMatch.operator
                      ? `${iptspMatch.operator.brandName} · ${iptspMatch.operatorType}`
                      : iptspMatch.operatorType}
                  </div>
                  <div className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                    {lang === 'bn' ? 'নম্বর' : 'Number'}: {iptspMatch.normalizedNumber}
                  </div>
                  {iptspMatch.portabilityWarning && (
                    <div className="text-[10px] leading-snug text-amber-700 dark:text-amber-300 pt-0.5">
                      {iptspMatch.portabilityWarning}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Floating partial saved contact suggestion right below the dialed number */}
          {!exactContactMatch && dialNumber && matchingContacts.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 max-w-full">
              {matchingContacts.slice(0, 2).map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => applyDialNumber(contact.phone)}
                  className="pd-glass inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl max-w-[240px] hover:border-[var(--pd-accent)] transition-colors touch-manipulation"
                >
                  <span className="w-6 h-6 rounded-full bg-[var(--pd-accent)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {getInitials(contact.name)}
                  </span>
                  <span className="text-left min-w-0">
                    <span className="block text-xs font-bold text-[#0B1220] dark:text-white truncate max-w-[165px]">
                      {contact.name}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-600 dark:text-[#AAB7CC] truncate">
                      {contact.phone}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {!exactContactMatch && dialNumber && (
            <div className="flex items-center justify-center gap-3 mt-1.5">
              <button
                type="button"
                onClick={() => onQuickAddContact(dialNumber)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--pd-accent)] hover:underline"
              >
                <UserPlus className="w-3 h-3" />
                Save contact
              </button>
              <button
                type="button"
                onClick={() => onOpenSms(dialNumber)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
              >
                <MessageSquare className="w-3 h-3" />
                SMS
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Anchored Controls + Keypad + Action Row */}
        <div className="w-full flex flex-col items-center shrink-0 mt-auto">
          {/* Centered Compact Controls Stack */}
          <div className="flex flex-col items-center gap-1.5 mb-3 w-full relative">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {/* Paste chip */}
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="pd-glass inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-[11px] font-semibold text-[#0B1220] dark:text-white hover:border-[var(--pd-accent)] transition-colors max-w-[180px] touch-manipulation"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[var(--pd-accent)] shrink-0" />
                <span className="truncate">
                  {clipboardText ? `Paste ${clipboardText}` : 'Paste'}
                </span>
              </button>

              {/* SIM Picker selector */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSimDropdown((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-blue-500/12 dark:bg-blue-500/18 border border-blue-500/25 dark:border-blue-400/28 backdrop-blur-md text-[11px] font-semibold text-blue-700 dark:text-[#93C5FD] transition-colors touch-manipulation"
                >
                  <Phone className="w-3 h-3 shrink-0" />
                  <span>{currentSimLabel}</span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>

                {showSimDropdown && (
                  <div className="pd-glass-strong pd-animate-in absolute left-1/2 -translate-x-1/2 bottom-9 z-30 w-60 rounded-2xl p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDefaultSim('ask');
                        setShowSimDropdown(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold transition-colors ${
                        defaultSimId === 'ask'
                          ? 'bg-[var(--pd-accent)] text-white'
                          : 'text-[#0B1220] dark:text-white hover:bg-slate-900/5 dark:hover:bg-white/10'
                      }`}
                    >
                      No default · Ask every time
                    </button>
                    {enabledSims.map((sim) => (
                      <button
                        key={sim.id}
                        type="button"
                        onClick={() => {
                          onUpdateDefaultSim(sim.id);
                          onSelectAccount(sim.id);
                          setShowSimDropdown(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold transition-colors ${
                          defaultSimId === sim.id
                            ? 'bg-[var(--pd-accent)] text-white'
                            : 'text-[#0B1220] dark:text-white hover:bg-slate-900/5 dark:hover:bg-white/10'
                        }`}
                      >
                        {sim.label} · {sim.carrier}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {/* Worldwide Calling Country selector (auto-detects on +code) */}
              <label className="relative inline-flex items-center px-3 h-7 rounded-full bg-[#EAF7F0] dark:bg-[#0B291D] text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4] cursor-pointer max-w-[200px]">
                <select
                  value={activeCountry.iso}
                  onChange={(e) => {
                    const match = COUNTRY_CODES.find((c) => c.iso === e.target.value);
                    if (match) onUpdateCountry(match.code, match.name);
                  }}
                  aria-label="Calling country"
                  className="bg-transparent pr-1 text-[11px] font-semibold focus:outline-none cursor-pointer truncate max-w-[180px]"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={`${c.iso}-${c.code}`} value={c.iso} className="text-[#0B1526]">
                      {c.flag} {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>

              {/* SIP Status chip */}
              <button
                type="button"
                onClick={onOpenSipSettings}
                className={`inline-flex items-center gap-1 px-3 h-7 rounded-full text-[11px] font-semibold transition-colors touch-manipulation ${
                  registeredSipCount > 0 && downSipCount === 0
                    ? 'bg-[#EAF7F0] dark:bg-[#0B291D] text-[#15803D] dark:text-[#4ADE80]'
                    : registeredSipCount > 0 && downSipCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    : downSipCount > 0
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                    : checkingSipCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    : 'bg-[#F1F5F9] dark:bg-[#111D33] text-[#52647D] dark:text-[#94A3B8]'
                }`}
              >
                <Wifi className="w-3 h-3" />
                <span>
                  {registeredSipCount > 0 && downSipCount > 0
                    ? `SIP ${registeredSipCount} Up · ${downSipCount} Down`
                    : registeredSipCount > 0
                    ? `SIP Online (${registeredSipCount})`
                    : downSipCount > 0
                    ? `SIP Down (${downSipCount})`
                    : checkingSipCount > 0
                    ? 'Checking SIP...'
                    : 'SIP Offline'}
                </span>
              </button>
            </div>
          </div>

          {/* Compact Frosted Glass Container with Circular 3×4 Keypad */}
          <div
            className="pd-glass w-full max-w-[304px] sm:max-w-[324px] rounded-[30px] p-3 sm:p-3.5 mb-3"
            role="group"
            aria-label="Dial keypad"
          >
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 place-items-center">
              {KEYPAD_KEYS.map((key) => {
                const hasSpeedDial = Boolean(speedDial[key.digit]);
                return (
                  <button
                    key={key.digit}
                    type="button"
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === 'mouse') return;
                      handleKeyDown(key.digit);
                    }}
                    onPointerUp={() => handleKeyUp(key.digit)}
                    onPointerLeave={() => {
                      if (keyHoldTimer.current) {
                        window.clearTimeout(keyHoldTimer.current);
                        keyHoldTimer.current = null;
                      }
                    }}
                    onPointerCancel={() => {
                      if (keyHoldTimer.current) {
                        window.clearTimeout(keyHoldTimer.current);
                        keyHoldTimer.current = null;
                      }
                    }}
                    title={
                      key.digit === '1'
                        ? `Hold for Voicemail (${voicemailNumber})`
                        : hasSpeedDial
                        ? `Hold for Speed Dial #${key.digit}`
                        : undefined
                    }
                    className="pd-glass-key w-[60px] h-[60px] sm:w-[66px] sm:h-[66px] rounded-full flex flex-col items-center justify-center select-none touch-manipulation cursor-pointer"
                  >
                    <span className="text-[23px] sm:text-[25px] font-bold leading-none text-[#0B1220] dark:text-white">
                      {key.digit}
                    </span>
                    {key.sub && (
                      <span className="text-[9px] font-semibold tracking-[0.12em] text-slate-500 dark:text-[#AAB7CC] mt-0.5">
                        {key.sub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Action Row: Clear | Green Glass Call | Blue Glass SIP Call | Backspace */}
          <div className="w-full flex items-center justify-between gap-2 sm:gap-2.5 px-1 relative z-10">
            <button
              type="button"
              disabled={!dialNumber}
              onPointerDown={handleClearPointerDown}
              onPointerUp={handleClearPointerUp}
              onClick={handleClearClick}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Clear number"
              className="pd-glass w-12 h-12 rounded-full text-slate-600 dark:text-[#AAB7CC] hover:text-rose-500 active:scale-95 disabled:opacity-40 flex items-center justify-center shrink-0 transition-transform duration-150 cursor-pointer select-none touch-manipulation"
            >
              <Trash2 className="w-4 h-4 pointer-events-none" />
            </button>

            <button
              type="button"
              onClick={triggerSimCall}
              className="pd-glass-btn-success flex-1 h-[54px] px-3 rounded-full text-white flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-150 cursor-pointer select-none touch-manipulation"
            >
              <Phone className="w-5 h-5 shrink-0 pointer-events-none" />
              <div className="text-left leading-tight">
                <div className="text-sm font-bold whitespace-nowrap">Call</div>
                <div className="text-[10px] text-emerald-100 whitespace-nowrap">
                  {callButtonSub}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={triggerSipCall}
              className="pd-glass-btn-primary flex-1 h-[54px] px-3 rounded-full text-white flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-150 cursor-pointer select-none touch-manipulation"
            >
              <Wifi className="w-5 h-5 shrink-0 pointer-events-none" />
              <span className="text-sm font-bold whitespace-nowrap">SIP Call</span>
            </button>

            <button
              type="button"
              disabled={!dialNumber}
              onPointerDown={handleBackspacePointerDown}
              onPointerUp={handleBackspacePointerUp}
              onPointerLeave={handleBackspaceCancel}
              onPointerCancel={handleBackspaceCancel}
              onClick={handleBackspaceClick}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Delete digit (hold to clear)"
              className="pd-glass w-12 h-12 rounded-full text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white active:scale-95 disabled:opacity-40 flex items-center justify-center shrink-0 transition-transform duration-150 cursor-pointer select-none touch-manipulation"
            >
              <Delete className="w-5 h-5 pointer-events-none" />
            </button>
          </div>
        </div>
      </section>

      {/* Desktop Right Column: Contact Matches & Recent Calls */}
      <div className="hidden lg:block lg:col-span-7 space-y-6">
        <section className="pd-glass rounded-3xl p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-[#0B1220] dark:text-white">
              {dialNumber || searchQuery ? t.dialer.matchingContacts : t.dialer.speedDial}
            </h2>
            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="w-4 h-4 text-slate-400 dark:text-[#AAB7CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`${t.common.search}...`}
                  className="pd-glass-input w-full h-9 pl-9 pr-3 text-sm rounded-xl text-[#0B1220] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#AAB7CC]/70"
                />
              </div>
              <button
                type="button"
                onClick={onSimulateIncoming}
                className="pd-glass inline-flex items-center gap-1.5 px-3 h-9 text-xs font-medium rounded-xl text-[#0B1220] dark:text-white hover:border-[var(--pd-accent)] whitespace-nowrap"
              >
                <PhoneIncoming className="w-3.5 h-3.5 text-[var(--pd-accent)]" />
                Test Call
              </button>
            </div>
          </div>

          {matchingContacts.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-8 text-center">
              {t.dialer.noMatches}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {matchingContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="pd-glass-subtle flex items-center justify-between gap-3 p-3.5 rounded-2xl"
                >
                  <button
                    type="button"
                    onClick={() => onDialNumberChange(contact.phone)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#14233D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(contact.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#0B1220] dark:text-white truncate">
                          {contact.name}
                        </span>
                        {contact.favorite && (
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-[#AAB7CC] truncate">
                        {contact.phone}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlaceCall(contact.phone, enabledSims[0]?.id ?? 'sim-1', contact)}
                    className="pd-glass-btn-success w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0"
                    aria-label={`Call ${contact.name}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="pd-glass rounded-3xl p-6">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-white mb-4">
            Recent Calls
          </h2>
          {recentCalls.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-6 text-center">
              {t.history.noHistory}
            </p>
          ) : (
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
              {recentCalls.map((rec) => (
                <div key={rec.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onDialNumberChange(rec.phoneNumber)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                      {rec.callerName}
                    </div>
                    <div className="text-xs text-[#52647D] dark:text-[#94A3B8] tabular-nums mt-0.5">
                      {rec.type} · {rec.accountLabel} · {formatTimeShort(rec.timestamp)}
                      {rec.durationSec > 0 ? ` · ${formatDuration(rec.durationSec)}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlaceCall(rec.phoneNumber, rec.accountId)}
                    className="w-10 h-10 rounded-full border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                    aria-label={`Redial ${rec.callerName}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* SIM Picker Sheet (when "Ask every time" is active) */}
      {showSimPicker && (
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
                  {dialNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSimPicker(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {enabledSims.map((sim) => (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => {
                    if (rememberDefaultSim) {
                      onUpdateDefaultSim(sim.id);
                    }
                    setShowSimPicker(false);
                    onSelectAccount(sim.id);
                    onPlaceCall(dialNumber.trim(), sim.id, exactContactMatch);
                  }}
                  className="w-full h-14 px-4 rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] hover:border-[#16A34A] flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-3">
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
                  </div>
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2.5 pt-1 px-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberDefaultSim}
                onChange={(e) => setRememberDefaultSim(e.target.checked)}
                className="w-4 h-4 accent-[var(--pd-accent)] rounded"
              />
              <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
                Set as default SIM for future calls
              </span>
            </label>
          </div>
        </div>
      )}

      {/* SIP Account Picker Sheet */}
      {showSipPicker && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose SIP account to call"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  Choose SIP account
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8]">
                  {dialNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSipPicker(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {outgoingSips.map((sip) => {
                const isOnline = sip.status === 'registered';
                const isDown = sip.status === 'failed';
                return (
                  <button
                    key={sip.id}
                    type="button"
                    onClick={() => {
                      setShowSipPicker(false);
                      onSelectAccount(sip.id);
                      onPlaceCall(dialNumber.trim(), sip.id, exactContactMatch);
                    }}
                    className="w-full px-4 py-3 rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] hover:border-[var(--pd-accent)] flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 ${
                          isOnline ? 'bg-emerald-600' : isDown ? 'bg-rose-600' : 'bg-[var(--pd-accent)]'
                        }`}
                      >
                        <Wifi className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {sip.name}
                        </div>
                        <div className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] truncate">
                          {sip.username}@{sip.domain}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        isOnline
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isDown
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {isOnline ? 'Online' : isDown ? 'Down' : 'Offline'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
