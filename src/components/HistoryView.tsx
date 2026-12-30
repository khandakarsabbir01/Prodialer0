import { useMemo, useState } from 'react';
import {
  Ban,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Search,
  Send,
  Trash2,
  UserPlus,
  Wifi,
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

type DateFilter = 'any' | 'today' | 'yesterday' | '7d' | '30d';
type LengthFilter = 'any' | 'zero' | 'short' | 'medium' | 'long';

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
}

export function HistoryView({
  t,
  lang,
  callHistory,
  contacts,
  simAccounts,
  sipAccounts,
  defaultSipId,
  onPlaceCall,
  onOpenSms,
  onQuickAddContact,
  onBlockNumber,
  onDeleteRecord,
  onClearHistory,
}: HistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | CallType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('any');
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>('any');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const accountOptions = useMemo(() => {
    const sims = simAccounts.map((s) => ({ id: s.id, label: s.label }));
    const sips = sipAccounts.map((s) => ({ id: s.id, label: s.shortLabel }));
    return [...sims, ...sips];
  }, [simAccounts, sipAccounts]);

  const preferredSipId = useMemo(() => {
    const registered = sipAccounts.find((s) => s.id === defaultSipId && s.status === 'registered');
    if (registered) return registered.id;
    const anyRegistered = sipAccounts.find((s) => s.status === 'registered');
    return anyRegistered?.id ?? sipAccounts[0]?.id ?? 'sip-1';
  }, [sipAccounts, defaultSipId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = normalizePhone(q);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400_000;

    return callHistory.filter((rec) => {
      if (typeFilter !== 'all' && rec.type !== typeFilter) return false;
      if (accountFilter !== 'all' && rec.accountId !== accountFilter) return false;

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
  }, [callHistory, typeFilter, accountFilter, dateFilter, lengthFilter, search]);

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
        return <PhoneOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
    }
  };

  const typeLabel = (type: CallType) => {
    if (type === 'incoming') return t.history.incoming;
    if (type === 'outgoing') return t.history.outgoing;
    if (type === 'missed') return t.history.missed;
    return t.history.rejected;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {t.history.title}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {filtered.length} records shown · {callHistory.filter((r) => r.type === 'missed').length} missed
          </p>
        </div>

        {callHistory.length > 0 &&
          (confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3.5 min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="px-3.5 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Confirm Clear
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.history.clearAll}
            </button>
          ))}
      </div>

      {/* Filters */}
      <section className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.common.search} call history...`}
              className="w-full h-10 pl-9 pr-3 text-sm rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#94A3B8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              aria-label="Filter by account"
              className="h-10 px-3 text-xs font-medium rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9]"
            >
              <option value="all">Account: All</option>
              {accountOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilter)}
              aria-label="Filter by date"
              className="h-10 px-3 text-xs font-medium rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9]"
            >
              <option value="any">Date: Any date</option>
              <option value="today">Date: Today</option>
              <option value="yesterday">Date: Yesterday</option>
              <option value="7d">Date: Last 7 days</option>
              <option value="30d">Date: Last 30 days</option>
            </select>

            <select
              value={lengthFilter}
              onChange={(e) => setLengthFilter(e.target.value as LengthFilter)}
              aria-label="Filter by call length"
              className="h-10 px-3 text-xs font-medium rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9]"
            >
              <option value="any">Length: Any length</option>
              <option value="zero">Not connected (0s)</option>
              <option value="short">Short (&lt; 1 min)</option>
              <option value="medium">Medium (1–5 min)</option>
              <option value="long">Long (&gt; 5 min)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] dark:bg-[#060B14] rounded-xl overflow-x-auto">
          {(['all', 'incoming', 'outgoing', 'missed', 'rejected'] as const).map((key) => {
            const label = key === 'all' ? t.common.all : typeLabel(key);
            const active = typeFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex-1 ${
                  active
                    ? 'bg-[var(--pd-accent)] text-white'
                    : 'text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Call Cards with Quick-Action Row */}
      {grouped.length === 0 ? (
        <div className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-12 text-center text-sm text-[#52647D] dark:text-[#94A3B8]">
          {t.history.noHistory}
        </div>
      ) : (
        <div className="space-y-6">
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

                  return (
                    <article
                      key={rec.id}
                      className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-2xl bg-[#0F2744] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(rec.callerName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                              {rec.callerName}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8]">
                              {rec.phoneNumber}
                            </div>
                            <div className="flex items-center flex-wrap gap-1.5 text-xs mt-1 tabular-nums">
                              {renderTypeIcon(rec.type)}
                              <span
                                className={
                                  rec.type === 'missed' || rec.type === 'rejected'
                                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                                    : rec.type === 'incoming'
                                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                    : 'text-[#0B1526] dark:text-[#E2E8F0] font-medium'
                                }
                              >
                                {typeLabel(rec.type)}
                              </span>
                              <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                              <span className="text-[#52647D] dark:text-[#94A3B8]">
                                {rec.accountLabel}
                                {rec.carrierName ? ` · ${rec.carrierName}` : ''}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8] mt-1">
                              {formatTimeShort(rec.timestamp)} ·{' '}
                              {rec.durationSec > 0 ? formatDuration(rec.durationSec) : 'Not connected'}
                              {rec.ringDurationSec ? ` · rang ${rec.ringDurationSec}s` : ''}
                              {rec.failoverNote ? ` · ${rec.failoverNote}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!matchedContact && (
                            <button
                              type="button"
                              onClick={() => onQuickAddContact(rec.phoneNumber)}
                              className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                              title={t.contacts.addContact}
                              aria-label="Add to contacts"
                            >
                              <UserPlus className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onBlockNumber(rec.phoneNumber, rec.callerName)}
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                            title="Block number"
                            aria-label={`Block ${rec.callerName}`}
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title={t.common.delete}
                            aria-label="Delete call record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Quick-Action Strip: Call, SIP, SMS, WhatsApp, Business, Telegram */}
                      <div className="grid grid-cols-6 gap-1.5 pt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
                        <button
                          type="button"
                          onClick={() => onPlaceCall(rec.phoneNumber, 'sim-1', matchedContact)}
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <Phone className="w-4 h-4 text-[var(--pd-accent)]" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
                            Call
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPlaceCall(rec.phoneNumber, preferredSipId, matchedContact)}
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
                            SIP
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenSms(rec.phoneNumber, matchedContact)}
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <MessageSquare className="w-4 h-4 text-[#0B1526] dark:text-[#CBD5E1]" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
                            SMS
                          </span>
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
                            WhatsApp
                          </span>
                        </a>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Open in WhatsApp Business"
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
                            Business
                          </span>
                        </a>

                        <a
                          href={tgUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
                        >
                          <Send className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          <span className="text-[10px] font-medium text-[#52647D] dark:text-[#94A3B8] whitespace-nowrap">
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
    </div>
  );
}
