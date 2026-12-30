import { useMemo, useState } from 'react';
import {
  Ban,
  MessageCircle,
  MessageSquare,
  MoreVertical,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';
import type { CallRecord, CallType, Contact, SimAccount, SipAccount } from '../types/prodialer';
import type { Translations } from '../data/i18n';
import {
  cleanDigitsForExternalApp,
  formatDateGroup,
  formatDuration,
  formatTimeShort,
  getInitials,
  normalizePhone,
} from '../utils/format';
import { isNativeAndroid, nativeOpenExternalApp } from '../utils/nativeBridge';

type DateFilter = 'any' | 'today' | 'yesterday' | '7d' | '30d';
type LengthFilter = 'any' | 'zero' | 'short' | 'medium' | 'long';

const AVATAR_PALETTE = [
  'bg-rose-500',
  'bg-violet-500',
  'bg-blue-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-teal-600',
  'bg-indigo-600',
  'bg-sky-600',
];

function getAvatarColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum += seed.charCodeAt(i);
  }
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

interface HistoryViewProps {
  t: Translations;
  lang: 'en' | 'bn';
  callHistory: CallRecord[];
  contacts: Contact[];
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  defaultSipId: string;
  onPlaceCall: (number: string, accountId: string, contact?: Contact) => void;
  onOpenSms: (number: string, contact?: Contact) => void;
  onQuickAddContact: (phone: string) => void;
  onBlockNumber: (phone: string, label?: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
  onRefreshHistory?: () => void;
  onOpenSipSettings?: () => void;
}

export function HistoryView({
  t,
  lang,
  callHistory,
  contacts,
  sipAccounts,
  defaultSipId,
  onPlaceCall,
  onOpenSms,
  onQuickAddContact,
  onBlockNumber,
  onDeleteRecord,
  onClearHistory,
  onRefreshHistory,
  onOpenSipSettings,
}: HistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | CallType>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('any');
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>('any');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [pendingSipCall, setPendingSipCall] = useState<{
    number: string;
    contact?: Contact;
  } | null>(null);

  const outgoingSips = useMemo(
    () => sipAccounts.filter((s) => s.enabled && s.callMode !== 'incoming_only'),
    [sipAccounts]
  );

  const onlineOutgoingSips = useMemo(
    () => outgoingSips.filter((s) => s.status === 'registered'),
    [outgoingSips]
  );

  const handleSipQuickCall = (phoneNumber: string, matchedContact?: Contact) => {
    if (outgoingSips.length === 0) {
      if (onOpenSipSettings) onOpenSipSettings();
      return;
    }
    if (outgoingSips.length === 1) {
      onPlaceCall(phoneNumber, outgoingSips[0].id, matchedContact);
      return;
    }
    const preferredOnline =
      onlineOutgoingSips.find((s) => s.id === defaultSipId) ?? null;
    if (preferredOnline && onlineOutgoingSips.length === 1) {
      onPlaceCall(phoneNumber, preferredOnline.id, matchedContact);
      return;
    }
    setPendingSipCall({ number: phoneNumber, contact: matchedContact });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = normalizePhone(q);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400_000;

    return callHistory.filter((rec) => {
      if (typeFilter !== 'all' && rec.type !== typeFilter) return false;

      if (dateFilter !== 'any') {
        const ts = new Date(rec.timestamp).getTime();
        if (dateFilter === 'today' && ts < startOfToday) return false;
        if (dateFilter === 'yesterday' && (ts < startOfYesterday || ts >= startOfToday)) return false;
        if (dateFilter === '7d' && ts < now.getTime() - 7 * 86400_000) return false;
        if (dateFilter === '30d' && ts < now.getTime() - 30 * 86400_000) return false;
      }

      if (lengthFilter !== 'any') {
        if (lengthFilter === 'zero' && rec.durationSec > 0) return false;
        if (lengthFilter === 'short' && (rec.durationSec === 0 || rec.durationSec >= 60)) return false;
        if (lengthFilter === 'medium' && (rec.durationSec < 60 || rec.durationSec > 300)) return false;
        if (lengthFilter === 'long' && rec.durationSec <= 300) return false;
      }

      if (!q) return true;
      return (
        rec.callerName.toLowerCase().includes(q) ||
        rec.accountLabel.toLowerCase().includes(q) ||
        (rec.carrierName?.toLowerCase().includes(q) ?? false) ||
        (digits.length > 0 && normalizePhone(rec.phoneNumber).includes(digits))
      );
    });
  }, [callHistory, typeFilter, dateFilter, lengthFilter, search]);

  const grouped = useMemo(() => {
    const groups: { label: string; items: CallRecord[] }[] = [];
    filtered.forEach((rec) => {
      const label = formatDateGroup(rec.timestamp, lang);
      const existing = groups.find((g) => g.label === label);
      if (existing) existing.items.push(rec);
      else groups.push({ label, items: [rec] });
    });
    return groups;
  }, [filtered, lang]);

  const renderTypeIcon = (type: CallType) => {
    switch (type) {
      case 'incoming':
        return <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
      case 'outgoing':
        return <PhoneOutgoing className="w-3.5 h-3.5 text-[var(--pd-accent)]" />;
      case 'missed':
        return <PhoneMissed className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
      case 'rejected':
        return <PhoneOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
    }
  };

  const typeLabel = (type: CallType) => {
    if (type === 'incoming') return t.history.incoming;
    if (type === 'outgoing') return t.history.outgoing;
    if (type === 'missed') return t.history.missed;
    return t.history.rejected;
  };

  return (
    <div className="space-y-4">
      {/* Header: Recents / Call history + circular Refresh & Trash buttons */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {lang === 'bn' ? 'রিসেন্টস' : 'Recents'}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8]">
            {lang === 'bn' ? 'কল হিস্ট্রি' : 'Call history'} · {filtered.length}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onRefreshHistory && (
            <button
              type="button"
              onClick={onRefreshHistory}
              aria-label="Refresh call history"
              className="w-10 h-10 rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[var(--pd-accent)] flex items-center justify-center hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
          {callHistory.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 h-9 rounded-full border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="px-3 h-9 rounded-full bg-rose-600 text-white text-xs font-semibold"
                >
                  Clear
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label={t.history.clearAll}
                className="w-10 h-10 rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-rose-600 dark:text-rose-400 flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ))}
        </div>
      </div>

      {/* Rounded Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search call history..."
          className="w-full h-12 pl-11 pr-4 text-sm rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[var(--pd-accent)]"
        />
      </div>

      {/* Horizontal Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        {(['all', 'incoming', 'outgoing', 'missed', 'rejected'] as const).map((key) => {
          const label = key === 'all' ? t.common.all : typeLabel(key);
          const active = typeFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`px-4 h-9 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[var(--pd-accent)] border-[var(--pd-accent)] text-white'
                  : 'bg-white dark:bg-[#0C1424] border-[#D8E2EE] dark:border-[#1E2E4A] text-[#334155] dark:text-[#CBD5E1]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Compact Date & Length Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            aria-label="Filter by date"
            className="bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="any" className="text-[#0B1526]">Date: Any date</option>
            <option value="today" className="text-[#0B1526]">Date: Today</option>
            <option value="yesterday" className="text-[#0B1526]">Date: Yesterday</option>
            <option value="7d" className="text-[#0B1526]">Date: Last 7 days</option>
            <option value="30d" className="text-[#0B1526]">Date: Last 30 days</option>
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
          <select
            value={lengthFilter}
            onChange={(e) => setLengthFilter(e.target.value as LengthFilter)}
            aria-label="Filter by call length"
            className="bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="any" className="text-[#0B1526]">Length: Any length</option>
            <option value="zero" className="text-[#0B1526]">Not connected (0s)</option>
            <option value="short" className="text-[#0B1526]">Short (&lt; 1 min)</option>
            <option value="medium" className="text-[#0B1526]">Medium (1–5 min)</option>
            <option value="long" className="text-[#0B1526]">Long (&gt; 5 min)</option>
          </select>
        </label>
      </div>

      {/* Grouped Call Cards with Circular Quick-Action Buttons */}
      {grouped.length === 0 ? (
        <div className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-3xl p-12 text-center text-sm text-[#52647D] dark:text-[#94A3B8]">
          {t.history.noHistory}
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <div key={group.label} className="space-y-3">
              <h2 className="text-xs font-semibold text-[#52647D] dark:text-[#94A3B8] px-1">
                {group.label}
              </h2>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                {group.items.map((rec) => {
                  const matchedContact = contacts.find(
                    (c) =>
                      c.id === rec.contactId ||
                      normalizePhone(c.phone) === normalizePhone(rec.phoneNumber)
                  );
                  const cleanDigits = cleanDigitsForExternalApp(rec.phoneNumber);
                  const waUrl = `https://wa.me/${cleanDigits}`;
                  const tgUrl = `https://t.me/+${cleanDigits}`;
                  const isMissedOrRejected = rec.type === 'missed' || rec.type === 'rejected';
                  const menuOpen = openMenuId === rec.id;

                  return (
                    <article
                      key={rec.id}
                      className="bg-white dark:bg-[#0C1424] border border-[#E2E8F0] dark:border-[#1E2E4A] rounded-[26px] p-4 space-y-3.5 shadow-xs relative"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0 ${getAvatarColor(
                              rec.callerName || rec.phoneNumber
                            )}`}
                          >
                            {getInitials(rec.callerName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                              {rec.callerName}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs mt-0.5 tabular-nums truncate">
                              {renderTypeIcon(rec.type)}
                              <span
                                className={
                                  isMissedOrRejected
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : rec.type === 'incoming'
                                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    : 'text-[#334155] dark:text-[#CBD5E1] font-semibold'
                                }
                              >
                                {typeLabel(rec.type)} · {rec.accountLabel}
                                {rec.carrierName ? ` · ${rec.carrierName}` : ''}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                              {formatTimeShort(rec.timestamp)} ·{' '}
                              {rec.durationSec > 0 ? formatDuration(rec.durationSec) : 'Not connected'}
                            </div>
                          </div>
                        </div>

                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => setOpenMenuId(menuOpen ? null : rec.id)}
                            aria-label="More options"
                            className="w-9 h-9 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div className="absolute right-0 top-10 z-20 w-44 rounded-2xl bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] shadow-xl p-1.5 text-xs font-medium space-y-0.5">
                              {!matchedContact && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onQuickAddContact(rec.phoneNumber);
                                  }}
                                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  Save Contact
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onBlockNumber(rec.phoneNumber, rec.callerName);
                                }}
                                className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Block Number
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onDeleteRecord(rec.id);
                                }}
                                className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 6 Circular Quick-Action Buttons */}
                      <div className="grid grid-cols-6 gap-1 pt-2 border-t border-[#F1F5F9] dark:border-[#1E2E4A]">
                        <button
                          type="button"
                          onClick={() => onPlaceCall(rec.phoneNumber, rec.accountId, matchedContact)}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#EFF6FF] dark:bg-[#112240] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                            <Phone className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            Call
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSipQuickCall(rec.phoneNumber, matchedContact)}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center ${
                              onlineOutgoingSips.length > 0
                                ? 'bg-[#ECFDF5] dark:bg-[#0B291D] text-emerald-600 dark:text-emerald-400'
                                : outgoingSips.length > 0
                                ? 'bg-[#EFF6FF] dark:bg-[#112240] text-[#2563EB] dark:text-[#60A5FA]'
                                : 'bg-[#F1F5F9] dark:bg-[#111D33] text-[#64748B] dark:text-[#94A3B8]'
                            }`}
                          >
                            <Wifi className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            SIP
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenSms(rec.phoneNumber, matchedContact)}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#EEF2FF] dark:bg-[#172042] text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <MessageSquare className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            SMS
                          </span>
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            if (isNativeAndroid()) {
                              e.preventDefault();
                              void nativeOpenExternalApp(waUrl, 'com.whatsapp');
                            }
                          }}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#ECFDF5] dark:bg-[#0B291D] text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <MessageCircle className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            WhatsApp
                          </span>
                        </a>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            if (isNativeAndroid()) {
                              e.preventDefault();
                              void nativeOpenExternalApp(waUrl, 'com.whatsapp.w4b');
                            }
                          }}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#F0FDFA] dark:bg-[#0C292A] text-teal-600 dark:text-teal-400 flex items-center justify-center">
                            <MessageCircle className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            Business
                          </span>
                        </a>

                        <a
                          href={tgUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => {
                            if (isNativeAndroid()) {
                              e.preventDefault();
                              void nativeOpenExternalApp(tgUrl, 'org.telegram.messenger');
                            }
                          }}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="w-10 h-10 rounded-full bg-[#F0F9FF] dark:bg-[#0C2538] text-sky-600 dark:text-sky-400 flex items-center justify-center">
                            <Send className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            Telegram
                          </span>
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SIP Account Picker Sheet */}
      {pendingSipCall && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose SIP account"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  Choose SIP account
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8]">
                  {pendingSipCall.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingSipCall(null)}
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
                      const target = pendingSipCall;
                      setPendingSipCall(null);
                      onPlaceCall(target.number, sip.id, target.contact);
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
