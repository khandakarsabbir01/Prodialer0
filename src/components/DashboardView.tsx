import { useMemo } from 'react';
import {
  Bell,
  CheckCircle2,
  Grid3x3,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
} from 'lucide-react';
import type {
  CallRecord,
  CallReminder,
  NetworkEvent,
  NetworkSnapshot,
  SimAccount,
  SipAccount,
} from '../types/prodialer';
import type { SipRuntimeStatus } from '../utils/nativeBridge';
import { formatDuration, formatTimeShort, getInitials } from '../utils/format';
import { NetworkMonitorCard } from './NetworkMonitorCard';

interface DashboardViewProps {
  lang: 'en' | 'bn';
  isNativeApp: boolean;
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  sipRuntimeStatus: SipRuntimeStatus | null;
  callHistory: CallRecord[];
  reminders: CallReminder[];
  networkSnapshot: NetworkSnapshot;
  networkEvents: NetworkEvent[];
  onOpenDialer: () => void;
  onOpenHistory: () => void;
  onOpenSipCenter: () => void;
  onOpenSettings: () => void;
  onPlaceCall: (number: string, accountId: string) => void;
  onRefreshNetwork: () => void;
  onForceReconnectSip?: () => void;
  onToggleReminderDone: (id: string) => void;
  onDeleteReminder: (id: string) => void;
}

export function DashboardView({
  lang,
  isNativeApp,
  simAccounts,
  sipAccounts,
  sipRuntimeStatus,
  callHistory,
  reminders,
  networkSnapshot,
  networkEvents,
  onOpenDialer,
  onOpenHistory,
  onOpenSipCenter,
  onOpenSettings,
  onPlaceCall,
  onRefreshNetwork,
  onForceReconnectSip,
  onToggleReminderDone,
  onDeleteReminder,
}: DashboardViewProps) {
  const isBn = lang === 'bn';

  const todayStats = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    let incoming = 0;
    let outgoing = 0;
    let missed = 0;
    let totalSec = 0;

    for (let i = 0; i < callHistory.length; i += 1) {
      const rec = callHistory[i];
      const dt = new Date(rec.timestamp);
      if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) continue;
      if (rec.type === 'incoming') incoming += 1;
      else if (rec.type === 'outgoing') outgoing += 1;
      else missed += 1;
      totalSec += rec.durationSec || 0;
    }

    return { incoming, outgoing, missed, totalSec };
  }, [callHistory]);

  const enabledSipCount = sipAccounts.filter((a) => a.enabled).length;
  const registeredSipCount =
    isNativeApp && sipRuntimeStatus
      ? sipRuntimeStatus.registeredCount
      : sipAccounts.filter((a) => a.enabled && a.status === 'registered').length;

  const recentCalls = useMemo(() => callHistory.slice(0, 5), [callHistory]);
  const openReminders = useMemo(
    () =>
      reminders
        .filter((r) => !r.done)
        .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
        .slice(0, 5),
    [reminders]
  );

  const sim1 = simAccounts[0];
  const sim2 = simAccounts[1];
  const sip1 = sipAccounts[0];
  const sip2 = sipAccounts[1];

  const renderSipStatusColor = (status?: SipAccount['status']) => {
    if (status === 'registered') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'failed') return 'text-rose-600 dark:text-rose-400';
    if (status === 'registering' || status === 'connecting')
      return 'text-amber-600 dark:text-amber-400';
    return 'text-[#64748B] dark:text-[#94A3B8]';
  };

  const renderSipStatusLabel = (acc?: SipAccount) => {
    if (!acc) return isBn ? 'যুক্ত করা হয়নি' : 'Not configured';
    if (!acc.enabled) return isBn ? 'বন্ধ' : 'Disabled';
    if (acc.status === 'registered')
      return `${isBn ? 'অনলাইন' : 'Online'}${acc.latencyMs ? ` · ${acc.latencyMs}ms` : ''}`;
    if (acc.status === 'failed') return isBn ? 'ব্যর্থ' : 'Failed';
    if (acc.status === 'registering' || acc.status === 'connecting')
      return isBn ? 'সংযুক্ত হচ্ছে...' : 'Connecting...';
    return isBn ? 'অফলাইন' : 'Offline';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight leading-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {isBn ? 'ড্যাশবোর্ড' : 'Dashboard'}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {isBn
              ? `${registeredSipCount}/${enabledSipCount} SIP রেজিস্টার্ড · ${simAccounts.filter((s) => s.enabled).length} SIM সক্রিয়`
              : `${registeredSipCount}/${enabledSipCount} SIP registered · ${simAccounts.filter((s) => s.enabled).length} SIM active`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSipCenter}
            className="pd-glass inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-xs font-semibold text-[#0B1526] dark:text-white hover:border-[var(--pd-accent)] cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[var(--pd-accent)]" />
            {isBn ? 'SIP কন্ট্রোল' : 'SIP Center'}
          </button>
          <button
            type="button"
            onClick={onOpenDialer}
            className="pd-glass-btn-primary inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-xs font-semibold text-white cursor-pointer"
          >
            <Grid3x3 className="w-4 h-4" />
            {isBn ? 'কুইক ডায়াল' : 'Quick Dial'}
          </button>
        </div>
      </div>

      {/* Today's Call Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="pd-glass rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
              {isBn ? 'আজকের ইনকামিং' : "Today's Incoming"}
            </span>
            <PhoneIncoming className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1526] dark:text-white mt-2">
            {todayStats.incoming}
          </div>
        </div>

        <div className="pd-glass rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
              {isBn ? 'আজকের আউটগোয়িং' : "Today's Outgoing"}
            </span>
            <PhoneOutgoing className="w-4 h-4 text-[var(--pd-accent)]" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1526] dark:text-white mt-2">
            {todayStats.outgoing}
          </div>
        </div>

        <div className="pd-glass rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
              {isBn ? 'মিসড / রিজেক্টেড' : 'Missed / Rejected'}
            </span>
            <PhoneMissed className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1526] dark:text-white mt-2">
            {todayStats.missed}
          </div>
        </div>

        <div className="pd-glass rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
              {isBn ? 'রেজিস্টার্ড SIP' : 'Registered SIP'}
            </span>
            <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1526] dark:text-white mt-2">
            {registeredSipCount}/{enabledSipCount}
          </div>
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
            {todayStats.totalSec > 0
              ? `${isBn ? 'আজ কথা:' : 'Talk:'} ${formatDuration(todayStats.totalSec)}`
              : isBn
                ? 'কোনো কানেক্টেড কল নেই'
                : 'No talk time today'}
          </div>
        </div>
      </div>

      {/* SIM & SIP Status Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { key: 'sim1', label: 'SIM 1', sim: sim1 },
          { key: 'sim2', label: 'SIM 2', sim: sim2 },
        ].map(({ key, label, sim }) => (
          <div key={key} className="pd-glass rounded-3xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-blue-500/15 text-[var(--pd-accent)] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-[#0B1526] dark:text-white">{label}</span>
              </div>
              <span
                className={`text-[11px] font-semibold ${
                  sim?.enabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {sim?.enabled
                  ? isBn
                    ? 'সক্রিয়'
                    : 'Ready'
                  : isBn
                    ? 'নেই'
                    : 'Unavailable'}
              </span>
            </div>
            <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
              {sim?.carrier || (isBn ? 'সিম পাওয়া যায়নি' : 'No SIM detected')}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] truncate">
              {sim?.number || (sim?.enabled ? `${isBn ? 'সিগন্যাল' : 'Signal'}: ${sim.signalStrength}/4` : '—')}
            </div>
          </div>
        ))}

        {[
          { key: 'sip1', label: 'SIP 1', sip: sip1 },
          { key: 'sip2', label: 'SIP 2', sip: sip2 },
        ].map(({ key, label, sip }) => (
          <div key={key} className="pd-glass rounded-3xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    sip?.status === 'registered'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : sip?.status === 'failed'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-slate-500/15 text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  <Wifi className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-[#0B1526] dark:text-white">{label}</span>
              </div>
              <span className={`text-[11px] font-semibold ${renderSipStatusColor(sip?.status)}`}>
                {renderSipStatusLabel(sip)}
              </span>
            </div>
            <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
              {sip?.name || (isBn ? 'খালি স্লট' : 'Unassigned')}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                {sip ? `${sip.username}@${sip.domain}` : isBn ? 'SIP যোগ করুন' : 'Add in SIP Center'}
              </span>
              {sip && isNativeApp && onForceReconnectSip && (
                <button
                  type="button"
                  onClick={onForceReconnectSip}
                  aria-label="Reconnect SIP"
                  className="text-[var(--pd-accent)] hover:opacity-80 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Network Monitor */}
      <NetworkMonitorCard
        lang={lang}
        snapshot={networkSnapshot}
        networkEvents={networkEvents}
        sipAccounts={sipAccounts}
        onRefresh={onRefreshNetwork}
      />

      {/* Call Reminders + Recent Calls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Upcoming Reminders */}
        <section className="pd-glass lg:col-span-5 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {isBn ? 'কল রিমাইন্ডার' : 'Call Reminders'}
              </h2>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
              {openReminders.length}
            </span>
          </div>

          {openReminders.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
              {isBn
                ? 'কোনো পেন্ডিং রিমাইন্ডার নেই। কল হিস্ট্রির ⋮ মেনু থেকে রিমাইন্ডার যোগ করুন।'
                : 'No pending reminders. Add one from the ⋮ menu in Call History.'}
            </p>
          ) : (
            <div className="space-y-2">
              {openReminders.map((rem) => {
                const overdue = Date.parse(rem.dueAt) <= Date.now();
                return (
                  <div
                    key={rem.id}
                    className={`pd-glass-subtle rounded-2xl p-3 flex items-start justify-between gap-2.5 ${
                      overdue ? 'border border-amber-500/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0B1526] dark:text-white truncate">
                        {rem.callerName || rem.phoneNumber}
                      </div>
                      <div className="text-[11px] text-[#52647D] dark:text-[#CBD5E1] mt-0.5 break-words">
                        {rem.note}
                      </div>
                      <div
                        className={`text-[10px] font-mono tabular-nums mt-1 ${
                          overdue
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {new Date(rem.dueAt).toLocaleString([], {
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPlaceCall(rem.phoneNumber, 'ask')}
                        aria-label={`Call ${rem.callerName || rem.phoneNumber}`}
                        className="w-8 h-8 rounded-xl bg-[var(--pd-accent)] text-white flex items-center justify-center cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleReminderDone(rem.id)}
                        aria-label="Mark reminder done"
                        className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(rem.id)}
                        aria-label="Delete reminder"
                        className="w-8 h-8 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Calls */}
        <section className="pd-glass lg:col-span-7 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
              {isBn ? 'সাম্প্রতিক কল' : 'Recent Calls'}
            </h2>
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-xs font-semibold text-[var(--pd-accent)] hover:underline cursor-pointer"
            >
              {isBn ? 'সব দেখুন →' : 'View all →'}
            </button>
          </div>

          {recentCalls.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
              {isBn ? 'এখনো কোনো কল রেকর্ড নেই।' : 'No recent calls yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-900/8 dark:divide-white/10">
              {recentCalls.map((rec) => {
                const name = rec.callerName || rec.phoneNumber || 'Unknown';
                return (
                  <div
                    key={rec.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#0F2744] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(name)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {name}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate tabular-nums">
                          {rec.type} · {rec.accountLabel} · {formatTimeShort(rec.timestamp)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlaceCall(rec.phoneNumber, 'ask')}
                      aria-label={`Call ${name}`}
                      className="pd-glass-subtle w-9 h-9 rounded-full flex items-center justify-center text-[var(--pd-accent)] hover:border-[var(--pd-accent)] shrink-0 cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-slate-900/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <span>
              {isBn
                ? 'সকল কলিং অ্যাকাউন্ট ও ব্যাকগ্রাউন্ড সার্ভিস সেটিংস থেকে নিয়ন্ত্রণ করুন।'
                : 'Manage default accounts, battery setup & security in Settings.'}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-semibold text-[var(--pd-accent)] hover:underline cursor-pointer"
            >
              {isBn ? 'সেটিংস খুলুন' : 'Open Settings'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
