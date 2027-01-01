import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  MoreVertical,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  RefreshCw,
  Search,
  StickyNote,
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
import {
  detectIptspFromNumber,
  getOperatorBadgeGradient,
  getOperatorMonogram,
} from '../utils/bdIptspMatcher';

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
  defaultSimId: 'sim-1' | 'sim-2' | 'ask';
  defaultSipId: string;
  onPlaceCall: (number: string, accountId: string, contact?: Contact) => void;
  onOpenSms: (number: string, contact?: Contact) => void;
  onQuickAddContact: (phone: string) => void;
  onBlockNumber: (phone: string, label?: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
  onRefreshHistory?: () => void;
  onOpenSipSettings?: () => void;
  callNotes?: Record<string, string>;
  onSaveCallNote?: (recordId: string, note: string) => void;
  onAddReminder?: (phoneNumber: string, callerName: string, note: string, dueAt: string) => void;
}

export function HistoryView({
  t,
  lang,
  callHistory,
  contacts,
  simAccounts,
  sipAccounts,
  defaultSimId,
  defaultSipId,
  onPlaceCall,
  onOpenSms,
  onQuickAddContact,
  onBlockNumber,
  onDeleteRecord,
  onClearHistory,
  onRefreshHistory,
  onOpenSipSettings,
  callNotes = {},
  onSaveCallNote,
  onAddReminder,
}: HistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | CallType | 'failed'>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [noteModal, setNoteModal] = useState<{ rec: CallRecord; text: string } | null>(null);
  const [reminderModal, setReminderModal] = useState<{
    rec: CallRecord;
    note: string;
    dueLocal: string;
  } | null>(null);
  const [pendingSipCall, setPendingSipCall] = useState<{
    number: string;
    contact?: Contact;
  } | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const enabledSims = useMemo(
    () => simAccounts.filter((s) => s.enabled),
    [simAccounts]
  );

  const outgoingSips = useMemo(
    () => sipAccounts.filter((s) => s.enabled && s.callMode !== 'incoming_only'),
    [sipAccounts]
  );

  const onlineOutgoingSips = useMemo(
    () => outgoingSips.filter((s) => s.status === 'registered'),
    [outgoingSips]
  );

  const handleSimQuickCall = (phoneNumber: string, matchedContact?: Contact) => {
    if (defaultSimId === 'ask' && enabledSims.length > 1) {
      onPlaceCall(phoneNumber, 'ask', matchedContact);
      return;
    }
    const targetSimId =
      enabledSims.find((s) => s.id === defaultSimId)?.id ??
      enabledSims[0]?.id ??
      'sim-1';
    onPlaceCall(phoneNumber, targetSimId, matchedContact);
  };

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

  // O(1) contact lookup maps so thousands of call logs never freeze the UI
  const contactLookup = useMemo(() => {
    const byId = new Map<string, Contact>();
    const byPhone = new Map<string, Contact>();
    for (let i = 0; i < contacts.length; i += 1) {
      const c = contacts[i];
      if (!c) continue;
      if (c.id) byId.set(c.id, c);
      const norm = normalizePhone(c.phone || '');
      if (norm && !byPhone.has(norm)) byPhone.set(norm, c);
    }
    return { byId, byPhone };
  }, [contacts]);

  // Reset visible window whenever filters/search change
  useEffect(() => {
    setVisibleCount(60);
  }, [typeFilter, search]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = normalizePhone(q);

    return callHistory.filter((rec) => {
      if (!rec) return false;
      if (typeFilter === 'failed') {
        if (rec.type !== 'rejected' && !rec.audioFailureReason && rec.durationSec > 0) return false;
        if (rec.type === 'incoming' && !rec.audioFailureReason) return false;
        if (rec.type === 'missed') return false;
      } else if (typeFilter !== 'all' && rec.type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (rec.callerName || '').toLowerCase().includes(q) ||
        (rec.accountLabel || '').toLowerCase().includes(q) ||
        (rec.carrierName?.toLowerCase().includes(q) ?? false) ||
        (callNotes[rec.id]?.toLowerCase().includes(q) ?? false) ||
        (digits.length > 0 && normalizePhone(rec.phoneNumber || '').includes(digits))
      );
    });
  }, [callHistory, typeFilter, search, callNotes]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const hasMore = filtered.length > visibleCount;

  // Seamlessly load the next batch of call logs as the user scrolls
  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return;
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 60, filtered.length));
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, filtered.length]);

  const grouped = useMemo(() => {
    const map = new Map<string, CallRecord[]>();
    for (let i = 0; i < visibleItems.length; i += 1) {
      const rec = visibleItems[i];
      const label = formatDateGroup(rec.timestamp, lang) || (lang === 'bn' ? 'অন্যান্য' : 'Other');
      const bucket = map.get(label);
      if (bucket) bucket.push(rec);
      else map.set(label, [rec]);
    }
    return Array.from(map, ([label, items]) => ({ label, items }));
  }, [visibleItems, lang]);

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
              className="pd-glass w-10 h-10 rounded-full text-[var(--pd-accent)] flex items-center justify-center hover:border-[var(--pd-accent)] transition-colors cursor-pointer"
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
                  className="pd-glass px-3 h-9 rounded-full text-xs font-semibold text-[#0B1220] dark:text-white cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="pd-glass-btn-danger px-3 h-9 rounded-full text-white text-xs font-semibold cursor-pointer"
                >
                  Clear
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label={t.history.clearAll}
                className="pd-glass w-10 h-10 rounded-full text-rose-500 flex items-center justify-center hover:border-rose-400/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ))}
        </div>
      </div>

      {/* Frosted Glass Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 dark:text-[#AAB7CC] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search call history..."
          className="pd-glass-input w-full h-12 pl-11 pr-4 text-sm rounded-full text-[#0B1220] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#AAB7CC]/70 focus:outline-none focus:border-[var(--pd-accent)]"
        />
      </div>

      {/* Horizontal Filter Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        {(['all', 'incoming', 'outgoing', 'missed', 'rejected', 'failed'] as const).map((key) => {
          const label =
            key === 'all'
              ? t.common.all
              : key === 'failed'
                ? lang === 'bn'
                  ? 'ব্যর্থ'
                  : 'Failed'
                : typeLabel(key);
          const active = typeFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`px-4 h-9 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'pd-glass-btn-primary text-white'
                  : 'pd-glass text-slate-700 dark:text-[#CBD5E1] hover:border-[var(--pd-accent)]/50'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Grouped Call Cards with Circular Quick-Action Buttons */}
      {grouped.length === 0 ? (
        <div className="pd-glass rounded-3xl p-12 text-center text-sm text-slate-600 dark:text-[#AAB7CC]">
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
                  const phoneRaw = rec.phoneNumber || '';
                  const phoneNorm = normalizePhone(phoneRaw);
                  const matchedContact =
                    (rec.contactId ? contactLookup.byId.get(rec.contactId) : undefined) ??
                    (phoneNorm ? contactLookup.byPhone.get(phoneNorm) : undefined);
                  const displayName = rec.callerName || phoneRaw || 'Unknown';
                  const cleanDigits = cleanDigitsForExternalApp(phoneRaw);
                  const waUrl = `https://wa.me/${cleanDigits}`;
                  const tgUrl = `https://t.me/+${cleanDigits}`;
                  const isMissedOrRejected = rec.type === 'missed' || rec.type === 'rejected';
                  const menuOpen = openMenuId === rec.id;
                  const iptspMatch = detectIptspFromNumber(phoneRaw);

                  return (
                    <article
                      key={rec.id}
                      className="pd-glass rounded-[26px] p-4 space-y-3.5 relative"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0 ${getAvatarColor(
                              displayName
                            )}`}
                          >
                            {getInitials(displayName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                              {displayName}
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
                            {iptspMatch.status !== 'none' && (
                              <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-blue-500/10 dark:bg-blue-500/15 border border-blue-500/20 max-w-full">
                                {iptspMatch.status === 'matched' && iptspMatch.operator && (
                                  <span
                                    className={`w-4 h-4 rounded-md bg-gradient-to-br ${getOperatorBadgeGradient(
                                      iptspMatch.operator.companyId
                                    )} text-white text-[8px] font-bold flex items-center justify-center shrink-0`}
                                  >
                                    {getOperatorMonogram(iptspMatch.operator.companyName)}
                                  </span>
                                )}
                                <span className="text-[10px] font-semibold text-blue-800 dark:text-blue-200 truncate">
                                  {iptspMatch.status === 'matched' && iptspMatch.operator
                                    ? iptspMatch.operator.companyName
                                    : iptspMatch.status === 'ambiguous'
                                    ? lang === 'bn'
                                      ? 'অস্পষ্ট অপারেটর'
                                      : 'Ambiguous Operator'
                                    : lang === 'bn'
                                    ? 'অজানা অপারেটর'
                                    : 'Unknown Operator'}
                                </span>
                                <span className="text-[9px] font-mono font-bold text-[var(--pd-accent)] dark:text-blue-300 shrink-0">
                                  {iptspMatch.matchedPrefix ? `${iptspMatch.matchedPrefix} · ` : ''}
                                  Bangladesh IPTSP
                                </span>
                              </div>
                            )}
                            {rec.accountKind === 'sip' &&
                              (typeof rec.rtpTxPackets === 'number' ||
                                typeof rec.rtpRxPackets === 'number' ||
                                rec.audioState ||
                                rec.audioFailureReason) && (() => {
                                const stateLabels: Record<string, string> = {
                                  two_way: 'Two-Way',
                                  tx_only: 'TX Only',
                                  rx_only: 'RX Only',
                                  no_audio: 'No Audio',
                                  hold: 'Hold',
                                  muted: 'Muted',
                                  codec_error: 'Codec Error',
                                  speaker_error: 'Speaker Error',
                                  connecting: 'Connecting',
                                };
                                const stateText = rec.audioState
                                  ? stateLabels[rec.audioState] ?? rec.audioState
                                  : '';
                                const isWarn =
                                  rec.audioState === 'tx_only' ||
                                  rec.audioState === 'rx_only' ||
                                  rec.audioState === 'no_audio' ||
                                  rec.audioState === 'codec_error' ||
                                  rec.audioState === 'speaker_error' ||
                                  Boolean(rec.algDetected);
                                return (
                                  <div className="mt-1 space-y-0.5 text-[10px] font-mono tabular-nums">
                                    <div
                                      className={
                                        isWarn
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-emerald-600 dark:text-emerald-400'
                                      }
                                    >
                                      {[
                                        rec.audioCodec,
                                        stateText,
                                        typeof rec.rtpTxPackets === 'number' || typeof rec.rtpRxPackets === 'number'
                                          ? `TX ${rec.rtpTxPackets ?? 0} / RX ${rec.rtpRxPackets ?? 0}`
                                          : '',
                                        rec.natMode ? rec.natMode.toUpperCase() : '',
                                        rec.algDetected ? 'SIP ALG' : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                    {rec.audioFailureReason && (
                                      <div className="font-sans text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
                                        {rec.audioFailureReason}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            {callNotes[rec.id] && (
                              <div className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-500/12 border border-amber-500/25 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200 max-w-full">
                                <StickyNote className="w-3 h-3 shrink-0" />
                                <span className="truncate">{callNotes[rec.id]}</span>
                              </div>
                            )}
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
                            <div className="pd-glass-strong pd-animate-in absolute right-0 top-10 z-20 w-44 rounded-2xl p-1.5 text-xs font-medium space-y-0.5">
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
                              {onSaveCallNote && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setNoteModal({ rec, text: callNotes[rec.id] ?? '' });
                                  }}
                                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                                >
                                  <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                                  {lang === 'bn' ? 'কল নোট' : 'Call Note'}
                                </button>
                              )}
                              {onAddReminder && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    const soon = new Date(Date.now() + 60 * 60 * 1000);
                                    const pad = (n: number) => String(n).padStart(2, '0');
                                    const local = `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`;
                                    setReminderModal({
                                      rec,
                                      note: lang === 'bn' ? 'কল ব্যাক করুন' : 'Call back',
                                      dueLocal: local,
                                    });
                                  }}
                                  className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                                >
                                  <Bell className="w-3.5 h-3.5 text-[var(--pd-accent)]" />
                                  {lang === 'bn' ? 'রিমাইন্ডার' : 'Add Reminder'}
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

                      {/* 6 Modern Quick-Action Icon Badges */}
                      <div className="grid grid-cols-6 gap-1.5 pt-3 border-t border-slate-900/8 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => handleSimQuickCall(rec.phoneNumber, matchedContact)}
                          className="group flex flex-col items-center gap-1.5 cursor-pointer"
                        >
                          <span className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.58)] ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95">
                            <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="currentColor" aria-hidden="true">
                              <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            Call
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSipQuickCall(rec.phoneNumber, matchedContact)}
                          className="group flex flex-col items-center gap-1.5 cursor-pointer"
                        >
                          <span
                            className={`w-11 h-11 rounded-[15px] text-white ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95 ${
                              onlineOutgoingSips.length > 0
                                ? 'bg-gradient-to-br from-[#10B981] to-[#047857] shadow-[0_6px_16px_-6px_rgba(16,185,129,0.58)]'
                                : outgoingSips.length > 0
                                ? 'bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] shadow-[0_6px_16px_-6px_rgba(37,99,235,0.5)]'
                                : 'bg-gradient-to-br from-slate-400 to-slate-600 shadow-[0_6px_14px_-6px_rgba(71,85,105,0.45)]'
                            }`}
                          >
                            <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" aria-hidden="true">
                              <path
                                d="M6.4 11.45a13.1 13.1 0 0 0 6.15 6.15l1.98-1.98a.95.95 0 0 1 .96-.23c1.05.35 2.18.54 3.35.54a.95.95 0 0 1 .95.95v3.12a.95.95 0 0 1-.95.95C10.17 20.95 3.05 13.83 3.05 5.16a.95.95 0 0 1 .95-.95h3.12a.95.95 0 0 1 .95.95c0 1.17.19 2.3.54 3.35a.95.95 0 0 1-.23.96L6.4 11.45Z"
                                fill="currentColor"
                              />
                              <path
                                d="M13.5 6.6a5.4 5.4 0 0 1 3.9 3.9M13.5 3.4a8.6 8.6 0 0 1 7.1 7.1"
                                stroke="currentColor"
                                strokeWidth="1.95"
                                strokeLinecap="round"
                              />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            SIP
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenSms(rec.phoneNumber, matchedContact)}
                          className="group flex flex-col items-center gap-1.5 cursor-pointer"
                        >
                          <span className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-white shadow-[0_6px_16px_-6px_rgba(79,70,229,0.58)] ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95">
                            <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" aria-hidden="true">
                              <path
                                d="M4 6.5A3.5 3.5 0 0 1 7.5 3h9A3.5 3.5 0 0 1 20 6.5v7A3.5 3.5 0 0 1 16.5 17H9l-4.2 3.3a.6.6 0 0 1-.97-.47V6.5Z"
                                fill="currentColor"
                              />
                              <circle cx="8.5" cy="10" r="1.25" fill="#4338CA" />
                              <circle cx="12" cy="10" r="1.25" fill="#4338CA" />
                              <circle cx="15.5" cy="10" r="1.25" fill="#4338CA" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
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
                          className="group flex flex-col items-center gap-1.5"
                        >
                          <span className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#25D366] to-[#128C7E] text-white shadow-[0_6px_16px_-6px_rgba(37,211,102,0.58)] ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95">
                            <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden="true">
                              <path d="M12.04 2a9.9 9.9 0 0 0-8.46 15.04L2.2 22l5.12-1.34A9.9 9.9 0 1 0 12.04 2Zm0 18.08a8.18 8.18 0 0 1-4.17-1.14l-.3-.18-3.04.8.81-2.96-.2-.31a8.18 8.18 0 1 1 6.9 3.79Zm4.49-6.13c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.78.96-.15.17-.29.19-.54.06-.25-.12-1.04-.38-1.99-1.22-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.1-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.55-1.34-.76-1.83-.2-.48-.41-.41-.56-.42h-.47c-.17 0-.44.06-.66.31-.23.25-.87.85-.87 2.07s.89 2.4 1.02 2.57c.12.17 1.75 2.67 4.24 3.75.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.08.14-1.18-.06-.1-.22-.16-.47-.29Z" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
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
                          className="group flex flex-col items-center gap-1.5"
                        >
                          <span className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#14B8A6] to-[#0F766E] text-white shadow-[0_6px_16px_-6px_rgba(15,118,110,0.58)] ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95">
                            <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden="true">
                              <path d="M12.04 2a9.9 9.9 0 0 0-8.46 15.04L2.2 22l5.12-1.34A9.9 9.9 0 1 0 12.04 2Zm0 18.08a8.18 8.18 0 0 1-4.17-1.14l-.3-.18-3.04.8.81-2.96-.2-.31a8.18 8.18 0 1 1 6.9 3.79Z" />
                              <path d="M9.1 7.65h3.56c1.5 0 2.52.76 2.52 1.98 0 .82-.45 1.46-1.18 1.72v.04c.96.21 1.56.92 1.56 1.93 0 1.41-1.12 2.28-2.85 2.28H9.1V7.65Zm3.2 3.16c.66 0 1.07-.32 1.07-.86 0-.54-.4-.84-1.08-.84h-1.42v1.7h1.43Zm.18 3.31c.76 0 1.24-.34 1.24-.96 0-.6-.48-.94-1.26-.94h-1.59v1.9h1.61Z" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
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
                          className="group flex flex-col items-center gap-1.5"
                        >
                          <span className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white shadow-[0_6px_16px_-6px_rgba(2,132,199,0.58)] ring-1 ring-white/25 flex items-center justify-center transition-transform duration-150 group-active:scale-95">
                            <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="currentColor" aria-hidden="true">
                              <path d="M20.665 3.717 2.935 10.554c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434Z" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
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
          {hasMore && (
            <div ref={loadMoreRef} className="pt-1 pb-2 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => Math.min(prev + 60, filtered.length))}
                className="px-5 h-10 rounded-full bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[var(--pd-accent)] hover:border-[var(--pd-accent)] transition-colors touch-manipulation"
              >
                {lang === 'bn'
                  ? `আরও দেখুন (${filtered.length - visibleCount} বাকি)`
                  : `Load more (${filtered.length - visibleCount} left)`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* SIP Account Picker Sheet */}
      {pendingSipCall && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose SIP account"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-3">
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

      {/* Call Note Modal */}
      {noteModal && onSaveCallNote && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Call Note"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  {lang === 'bn' ? 'কল নোট সংরক্ষণ' : 'Call Note'}
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] truncate">
                  {noteModal.rec.callerName || noteModal.rec.phoneNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={noteModal.text}
              onChange={(e) => setNoteModal({ ...noteModal, text: e.target.value })}
              placeholder={lang === 'bn' ? 'এই কল সম্পর্কে নোট লিখুন...' : 'Write a note about this call...'}
              className="pd-glass-input w-full rounded-2xl p-3 text-sm text-[#0B1220] dark:text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveCallNote(noteModal.rec.id, noteModal.text.trim());
                  setNoteModal(null);
                }}
                className="pd-glass-btn-primary px-5 h-10 rounded-xl text-white text-xs font-semibold"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call Reminder Modal */}
      {reminderModal && onAddReminder && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Call Reminder"
        >
          <div className="pd-glass-strong pd-animate-in w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  {lang === 'bn' ? 'কল রিমাইন্ডার' : 'Call Reminder'}
                </h3>
                <p className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] truncate">
                  {reminderModal.rec.callerName || reminderModal.rec.phoneNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReminderModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#52647D] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  {lang === 'bn' ? 'রিমাইন্ডার নোট' : 'Reminder Note'}
                </label>
                <input
                  type="text"
                  value={reminderModal.note}
                  onChange={(e) => setReminderModal({ ...reminderModal, note: e.target.value })}
                  className="pd-glass-input w-full h-11 px-3 rounded-xl text-sm text-[#0B1220] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  {lang === 'bn' ? 'সময় ও তারিখ' : 'Date & Time'}
                </label>
                <input
                  type="datetime-local"
                  value={reminderModal.dueLocal}
                  onChange={(e) => setReminderModal({ ...reminderModal, dueLocal: e.target.value })}
                  className="pd-glass-input w-full h-11 px-3 rounded-xl text-sm font-mono text-[#0B1220] dark:text-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReminderModal(null)}
                className="px-4 h-10 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const dueMs = Date.parse(reminderModal.dueLocal);
                  const iso = Number.isFinite(dueMs)
                    ? new Date(dueMs).toISOString()
                    : new Date(Date.now() + 60 * 60 * 1000).toISOString();
                  onAddReminder(
                    reminderModal.rec.phoneNumber,
                    reminderModal.rec.callerName || reminderModal.rec.phoneNumber,
                    reminderModal.note.trim() || (lang === 'bn' ? 'কল ব্যাক করুন' : 'Call back'),
                    iso
                  );
                  setReminderModal(null);
                }}
                className="pd-glass-btn-primary px-5 h-10 rounded-xl text-white text-xs font-semibold"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
