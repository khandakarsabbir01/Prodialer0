import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Delete,
  MessageSquare,
  Phone,
  PhoneIncoming,
  Plus,
  Search,
  Star,
  UserPlus,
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
  formatDuration,
  formatTimeShort,
  getInitials,
  normalizePhone,
  toT9Digits,
  triggerHaptic,
} from '../utils/format';

interface DialerViewProps {
  t: Translations;
  lang: 'en' | 'bn';
  dialNumber: string;
  onDialNumberChange: (value: string) => void;
  selectedAccountId: string;
  onSelectAccount: (accountId: string) => void;
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  contacts: Contact[];
  callHistory: CallRecord[];
  speedDial: SpeedDialMap;
  callingCountryCode: string;
  voicemailNumber: string;
  vibrateOnKeypress: boolean;
  dtmfEnabled: boolean;
  onPlaceCall: (number: string, accountId: string, contact?: Contact) => void;
  onSimulateIncoming: () => void;
  onOpenSms: (number: string, contact?: Contact) => void;
  onQuickAddContact: (phone: string) => void;
}

const KEYPAD_KEYS = [
  { digit: '1', sub: 'VM' },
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
  dialNumber,
  onDialNumberChange,
  selectedAccountId,
  onSelectAccount,
  simAccounts,
  sipAccounts,
  contacts,
  callHistory,
  speedDial,
  callingCountryCode,
  voicemailNumber,
  vibrateOnKeypress,
  dtmfEnabled,
  onPlaceCall,
  onSimulateIncoming,
  onOpenSms,
  onQuickAddContact,
}: DialerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const longPressTimer = useRef<number | null>(null);
  const keyHoldTimer = useRef<number | null>(null);
  const didLongPressKey = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      if (keyHoldTimer.current) window.clearTimeout(keyHoldTimer.current);
    };
  }, []);

  const enabledAccounts = useMemo(() => {
    const sims = simAccounts.filter((s) => s.enabled).map((s) => ({
      id: s.id,
      shortLabel: s.label,
      subLabel: s.carrier,
      kind: 'sim' as const,
      statusLabel: s.signalStrength > 0 ? 'Ready' : 'No signal',
      available: s.signalStrength > 0,
    }));
    const sips = sipAccounts.filter((s) => s.enabled).map((s) => ({
      id: s.id,
      shortLabel: s.shortLabel,
      subLabel: s.domain,
      kind: 'sip' as const,
      statusLabel:
        s.status === 'registered'
          ? 'Registered'
          : s.status === 'registering'
          ? 'Registering'
          : s.status === 'connecting'
          ? 'Connecting'
          : s.status === 'failed'
          ? 'Failed'
          : 'Unregistered',
      available: s.status === 'registered',
    }));
    return [...sims, ...sips];
  }, [simAccounts, sipAccounts]);

  const activeAccount =
    enabledAccounts.find((a) => a.id === selectedAccountId) ?? enabledAccounts[0];

  const matchingContacts = useMemo(() => {
    const q = (dialNumber || searchQuery).trim();
    if (!q) return contacts.filter((c) => c.favorite).slice(0, 6);
    const digitsOnly = normalizePhone(q);
    const lower = q.toLowerCase();
    return contacts
      .filter((c) => {
        const phoneClean = normalizePhone(c.phone);
        const nameLower = c.name.toLowerCase();
        const t9Name = toT9Digits(c.name);
        return (
          nameLower.includes(lower) ||
          (c.company?.toLowerCase().includes(lower) ?? false) ||
          (digitsOnly.length > 0 && phoneClean.includes(digitsOnly)) ||
          (digitsOnly.length > 0 && t9Name.includes(digitsOnly))
        );
      })
      .slice(0, 6);
  }, [contacts, dialNumber, searchQuery]);

  const recentCalls = useMemo(() => callHistory.slice(0, 4), [callHistory]);

  const exactContactMatch = useMemo(() => {
    const normalized = normalizePhone(dialNumber);
    if (!normalized) return undefined;
    return contacts.find((c) => normalizePhone(c.phone) === normalized);
  }, [contacts, dialNumber]);

  const pressDigit = (digit: string) => {
    if (dtmfEnabled) playDtmfTone(digit);
    if (vibrateOnKeypress) triggerHaptic(14);
    onDialNumberChange(dialNumber + digit);
  };

  const handleKeyDown = (digit: string) => {
    didLongPressKey.current = false;
    keyHoldTimer.current = window.setTimeout(() => {
      didLongPressKey.current = true;
      if (vibrateOnKeypress) triggerHaptic(28);
      if (digit === '0') {
        onDialNumberChange(dialNumber + '+');
      } else if (digit === '1' && voicemailNumber) {
        onPlaceCall(voicemailNumber, 'sim-1');
      } else if (speedDial[digit] && activeAccount) {
        const contact = contacts.find((c) => c.id === speedDial[digit]);
        if (contact) {
          onPlaceCall(contact.phone, activeAccount.id, contact);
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

  const handleBackspace = () => {
    if (dialNumber.length > 0) {
      onDialNumberChange(dialNumber.slice(0, -1));
    }
  };

  const handleBackspaceDown = () => {
    longPressTimer.current = window.setTimeout(() => {
      onDialNumberChange('');
    }, 520);
  };

  const handleBackspaceUp = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const triggerCall = () => {
    const target = dialNumber.trim();
    if (!target) {
      if (recentCalls[0]) {
        onDialNumberChange(recentCalls[0].phoneNumber);
      }
      return;
    }
    if (!activeAccount) return;
    onPlaceCall(target, activeAccount.id, exactContactMatch);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Primary Dialpad & Account Selector */}
      <section className="lg:col-span-5 xl:col-span-5 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] shadow-xs rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
              {t.dialer.title}
            </h1>
            <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
              {t.dialer.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onSimulateIncoming}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] transition-colors whitespace-nowrap shrink-0"
          >
            <PhoneIncoming className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            {t.common.simulateIncoming}
          </button>
        </div>

        {/* Account Selection before Calling */}
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs text-[#52647D] dark:text-[#94A3B8] mb-2">
            <span>{t.dialer.selectAccount}</span>
            {activeAccount && (
              <span className="tabular-nums font-medium text-[#0B1526] dark:text-[#E2E8F0]">
                {activeAccount.shortLabel} · {activeAccount.statusLabel}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {enabledAccounts.slice(0, 4).map((acc) => {
              const isSelected = activeAccount?.id === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onSelectAccount(acc.id)}
                  className={`min-h-[48px] px-2.5 py-2 rounded-xl text-left transition-colors border ${
                    isSelected
                      ? 'bg-[var(--pd-accent)] border-[var(--pd-accent)] text-white'
                      : 'bg-[#F4F7FB] dark:bg-[#111D33] border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:border-[var(--pd-accent)]/60'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap truncate">
                    {acc.shortLabel}
                  </div>
                  <div
                    className={`text-[11px] whitespace-nowrap truncate ${
                      isSelected ? 'text-blue-100' : 'text-[#52647D] dark:text-[#94A3B8]'
                    }`}
                  >
                    {acc.statusLabel}
                  </div>
                </button>
              );
            })}
          </div>
          {enabledAccounts.length > 4 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {enabledAccounts.slice(4).map((acc) => {
                const isSelected = activeAccount?.id === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectAccount(acc.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-[#D8E2EE] dark:border-[#1E2E4A] text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white'
                    }`}
                  >
                    {acc.shortLabel} · {acc.statusLabel}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Phone Number Display */}
        <div className="bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl px-4 py-3.5 mb-5">
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={dialNumber}
              onChange={(e) => onDialNumberChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  triggerCall();
                }
              }}
              placeholder={t.dialer.placeholder}
              aria-label="Phone number"
              className="w-full bg-transparent text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-wide text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#475569] focus:outline-none focus:ring-0"
            />
            {dialNumber && (
              <button
                type="button"
                onClick={handleBackspace}
                onMouseDown={handleBackspaceDown}
                onMouseUp={handleBackspaceUp}
                onMouseLeave={handleBackspaceUp}
                onTouchStart={handleBackspaceDown}
                onTouchEnd={handleBackspaceUp}
                title={t.dialer.clearHint}
                aria-label="Delete digit (hold to clear)"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#52647D] dark:text-[#94A3B8] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] hover:text-[#0B1526] dark:hover:text-white transition-colors shrink-0"
              >
                <Delete className="w-5 h-5" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between mt-1.5 min-h-[20px]">
            <span className="text-xs text-[#52647D] dark:text-[#94A3B8] truncate">
              {exactContactMatch
                ? `${exactContactMatch.name}${exactContactMatch.company ? ` · ${exactContactMatch.company}` : ''}`
                : dialNumber
                ? t.dialer.clearHint
                : activeAccount
                ? `${activeAccount.shortLabel} · ${callingCountryCode} · ${activeAccount.subLabel}`
                : ''}
            </span>
            {dialNumber && !exactContactMatch && (
              <button
                type="button"
                onClick={() => onQuickAddContact(dialNumber)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 ml-2"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {t.common.add}
              </button>
            )}
          </div>
        </div>

        {/* Numeric Keypad 0-9, *, # */}
        <div className="grid grid-cols-3 gap-2.5 mb-5" role="group" aria-label="Dial keypad">
          {KEYPAD_KEYS.map((key) => {
            const hasSpeedDial = Boolean(speedDial[key.digit]);
            return (
              <button
                key={key.digit}
                type="button"
                onMouseDown={() => handleKeyDown(key.digit)}
                onMouseUp={() => handleKeyUp(key.digit)}
                onMouseLeave={() => {
                  if (keyHoldTimer.current) {
                    window.clearTimeout(keyHoldTimer.current);
                    keyHoldTimer.current = null;
                  }
                }}
                onTouchStart={() => handleKeyDown(key.digit)}
                onTouchEnd={() => handleKeyUp(key.digit)}
                title={
                  key.digit === '1'
                    ? `Hold for Voicemail (${voicemailNumber})`
                    : hasSpeedDial
                    ? `Hold for Speed Dial #${key.digit}`
                    : undefined
                }
                className="h-[60px] rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] hover:bg-[#EBF1F8] dark:hover:bg-[#172744] active:scale-[0.97] transition-all border border-[#D8E2EE] dark:border-[#1E2E4A] flex flex-col items-center justify-center select-none"
              >
                <span className="text-[22px] font-mono font-semibold leading-none text-[#0B1526] dark:text-[#F1F5F9]">
                  {key.digit}
                </span>
                {key.sub && (
                  <span className="text-[10px] tracking-[0.14em] text-[#52647D] dark:text-[#94A3B8] mt-1">
                    {key.sub}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Action Row */}
        <div className="grid grid-cols-5 gap-2.5 items-center">
          <button
            type="button"
            disabled={!dialNumber.trim()}
            onClick={() => onOpenSms(dialNumber.trim(), exactContactMatch)}
            className="col-span-1 h-[54px] rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] disabled:opacity-40 flex items-center justify-center transition-colors"
            title={t.common.message}
            aria-label="Send SMS"
          >
            <MessageSquare className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={triggerCall}
            className="col-span-3 h-[54px] rounded-2xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] active:scale-[0.98] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all"
          >
            <Phone className="w-5 h-5" />
            <span className="whitespace-nowrap">
              {t.dialer.callNow} {activeAccount ? `· ${activeAccount.shortLabel}` : ''}
            </span>
          </button>

          <button
            type="button"
            disabled={!dialNumber.trim()}
            onClick={() => onQuickAddContact(dialNumber.trim())}
            className="col-span-1 h-[54px] rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] disabled:opacity-40 flex items-center justify-center transition-colors"
            title={t.contacts.addContact}
            aria-label="Add contact"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* Right Column: Contact Search Matches & Recent Calls */}
      <div className="lg:col-span-7 xl:col-span-7 space-y-6">
        {/* Search & Matching Contacts / Favorites */}
        <section className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] shadow-xs rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
              {dialNumber || searchQuery ? t.dialer.matchingContacts : t.dialer.speedDial}
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`${t.common.search}...`}
                className="w-full h-10 pl-9 pr-3 text-sm rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#94A3B8]"
              />
            </div>
          </div>

          {matchingContacts.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-8 text-center">
              {t.dialer.noMatches}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchingContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="group flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] hover:border-[#2563EB]/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onDialNumberChange(contact.phone)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(contact.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {contact.name}
                        </span>
                        {contact.favorite && (
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8] truncate">
                        {contact.phone}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenSms(contact.phone, contact)}
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#0C1424] hover:text-[#2563EB] transition-colors"
                      aria-label={`Message ${contact.name}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        activeAccount && onPlaceCall(contact.phone, activeAccount.id, contact)
                      }
                      className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center bg-[var(--pd-accent)] text-white hover:bg-[var(--pd-accent-hover)] transition-colors"
                      aria-label={`Call ${contact.name}`}
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Activity */}
        <section className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] shadow-xs rounded-3xl p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9] mb-4">
            Recent Calls
          </h2>
          {recentCalls.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-6 text-center">
              {t.history.noHistory}
            </p>
          ) : (
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
              {recentCalls.map((rec) => (
                <div
                  key={rec.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onDialNumberChange(rec.phoneNumber)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-sm font-medium text-[#0B1526] dark:text-[#F1F5F9] truncate">
                      {rec.callerName}
                    </div>
                    <div className="text-xs text-[#52647D] dark:text-[#94A3B8] flex items-center gap-1.5 flex-wrap tabular-nums mt-0.5">
                      <span
                        className={
                          rec.type === 'missed' || rec.type === 'rejected'
                            ? 'text-rose-600 dark:text-rose-400 font-medium'
                            : ''
                        }
                      >
                        {rec.type.charAt(0).toUpperCase() + rec.type.slice(1)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rec.accountLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimeShort(rec.timestamp)}</span>
                      {rec.durationSec > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatDuration(rec.durationSec)}</span>
                        </>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlaceCall(rec.phoneNumber, rec.accountId)}
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] transition-colors shrink-0"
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
    </div>
  );
}
