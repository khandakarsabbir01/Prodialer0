import { useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  BarChart3,
  CheckCircle2,
  Phone,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AppSettings,
  BlockedNumber,
  CallRecord,
  Contact,
  EmergencyContact,
  RoutingRules,
  SipAccount,
  SpeedDialMap,
} from '../types/prodialer';
import { formatDuration } from '../utils/format';

export type ActiveToolModal =
  | null
  | 'stats'
  | 'speedDial'
  | 'emergency'
  | 'blocked'
  | 'diagnostics'
  | 'licences';

interface SettingsToolsModalsProps {
  activeModal: ActiveToolModal;
  onClose: () => void;
  callHistory: CallRecord[];
  contacts: Contact[];
  sipAccounts: SipAccount[];
  routingRules: RoutingRules;
  settings: AppSettings;
  blockedNumbers: BlockedNumber[];
  speedDial: SpeedDialMap;
  emergencyContacts: EmergencyContact[];
  onAddBlocked: (number: string, label?: string) => void;
  onRemoveBlocked: (id: string) => void;
  onUpdateSpeedDial: (digit: string, contactId: string | null) => void;
  onAddEmergency: (name: string, number: string, category: string) => void;
  onRemoveEmergency: (id: string) => void;
  onPlaceCall: (number: string, accountId: string) => void;
}

export function SettingsToolsModals({
  activeModal,
  onClose,
  callHistory,
  contacts,
  sipAccounts,
  routingRules,
  settings,
  blockedNumbers,
  speedDial,
  emergencyContacts,
  onAddBlocked,
  onRemoveBlocked,
  onUpdateSpeedDial,
  onAddEmergency,
  onRemoveEmergency,
  onPlaceCall,
}: SettingsToolsModalsProps) {
  const [blockInput, setBlockInput] = useState('');
  const [blockLabel, setBlockLabel] = useState('');
  const [emgName, setEmgName] = useState('');
  const [emgNumber, setEmgNumber] = useState('');
  const [emgCat, setEmgCat] = useState('Personal');

  const stats = useMemo(() => {
    const total = callHistory.length;
    const incoming = callHistory.filter((r) => r.type === 'incoming').length;
    const outgoing = callHistory.filter((r) => r.type === 'outgoing').length;
    const missed = callHistory.filter((r) => r.type === 'missed').length;
    const rejected = callHistory.filter((r) => r.type === 'rejected').length;
    const totalSeconds = callHistory.reduce((s, r) => s + r.durationSec, 0);

    const byAccount = new Map<string, { count: number; seconds: number }>();
    callHistory.forEach((r) => {
      const prev = byAccount.get(r.accountLabel) ?? { count: 0, seconds: 0 };
      byAccount.set(r.accountLabel, {
        count: prev.count + 1,
        seconds: prev.seconds + r.durationSec,
      });
    });

    const byCaller = new Map<string, { name: string; count: number; seconds: number }>();
    callHistory.forEach((r) => {
      const prev = byCaller.get(r.phoneNumber) ?? { name: r.callerName, count: 0, seconds: 0 };
      byCaller.set(r.phoneNumber, {
        name: r.callerName,
        count: prev.count + 1,
        seconds: prev.seconds + r.durationSec,
      });
    });

    return {
      total,
      incoming,
      outgoing,
      missed,
      rejected,
      totalSeconds,
      accounts: Array.from(byAccount.entries()).sort((a, b) => b[1].count - a[1].count),
      topCallers: Array.from(byCaller.values())
        .sort((a, b) => b.count - a.count || b.seconds - a.seconds)
        .slice(0, 4),
    };
  }, [callHistory]);

  if (!activeModal) return null;

  const diagnosticChecks = [
    {
      name: 'Network Connectivity',
      ok: typeof navigator !== 'undefined' ? navigator.onLine : true,
      detail:
        typeof navigator !== 'undefined' && navigator.onLine
          ? 'Browser reports online connection'
          : 'Offline mode detected',
    },
    {
      name: 'Registered SIP Accounts',
      ok: sipAccounts.some((s) => s.status === 'registered'),
      detail: `${sipAccounts.filter((s) => s.status === 'registered').length} of ${sipAccounts.length} accounts registered`,
    },
    {
      name: 'SIP Audio Security',
      ok: settings.sipAudioSecurity !== 'legacy',
      detail:
        settings.sipAudioSecurity === 'srtp'
          ? 'SRTP over TLS enabled'
          : settings.sipAudioSecurity === 'auto'
          ? 'Auto-negotiate SRTP when supported'
          : 'Legacy unencrypted RTP selected',
    },
    {
      name: 'Duplicate Session Lock',
      ok: routingRules.preventDuplicateRegistration,
      detail: routingRules.preventDuplicateRegistration
        ? 'Per-account unique session lock active'
        : 'Session guard disabled',
    },
    {
      name: 'Failover Route Readiness',
      ok: routingRules.autoFailover,
      detail: routingRules.autoFailover
        ? 'Primary → Secondary → Backup routing enabled'
        : 'Manual SIP selection only',
    },
    {
      name: 'Background SIP Keep-Alive',
      ok: settings.sipBackgroundService,
      detail: settings.sipBackgroundService
        ? 'Persistent Foreground Service + Doze wake alarm enabled'
        : 'Background SIP service disabled',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="pd-glass-strong pd-animate-in w-full max-w-xl rounded-3xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {activeModal === 'stats' && <BarChart3 className="w-5 h-5 text-[var(--pd-accent)]" />}
            {activeModal === 'speedDial' && <Star className="w-5 h-5 text-amber-500" />}
            {activeModal === 'emergency' && <ShieldAlert className="w-5 h-5 text-rose-500" />}
            {activeModal === 'blocked' && <Ban className="w-5 h-5 text-rose-500" />}
            {activeModal === 'diagnostics' && <Activity className="w-5 h-5 text-emerald-500" />}
            <h2 className="text-lg font-bold text-[#0B1526] dark:text-[#F1F5F9]">
              {activeModal === 'stats' && 'Call Statistics'}
              {activeModal === 'speedDial' && 'Speed Dial (Hold 2–9)'}
              {activeModal === 'emergency' && 'Emergency Contacts'}
              {activeModal === 'blocked' && 'Blocked Numbers'}
              {activeModal === 'diagnostics' && 'SIP Diagnostics'}
              {activeModal === 'licences' && 'Open-Source Licences'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Call Statistics */}
        {activeModal === 'stats' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Total Calls', value: stats.total },
                { label: 'Talk Time', value: formatDuration(stats.totalSeconds) },
                { label: 'Incoming', value: stats.incoming },
                { label: 'Missed', value: stats.missed },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A]"
                >
                  <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
                    {item.label}
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#0B1526] dark:text-white mt-0.5">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#52647D] dark:text-[#94A3B8]">
                Breakdown by SIM / SIP Account
              </h3>
              {stats.accounts.length === 0 ? (
                <p className="text-xs text-[#52647D] dark:text-[#94A3B8]">No calls recorded yet.</p>
              ) : (
                stats.accounts.map(([label, data]) => {
                  const pct = stats.total > 0 ? Math.round((data.count / stats.total) * 100) : 0;
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium text-[#0B1526] dark:text-[#E2E8F0]">{label}</span>
                        <span className="font-mono text-[#52647D] dark:text-[#94A3B8]">
                          {data.count} calls · {formatDuration(data.seconds)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F4F7FB] dark:bg-[#111D33] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--pd-accent)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#52647D] dark:text-[#94A3B8]">
                Most Contacted
              </h3>
              <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
                {stats.topCallers.map((caller) => (
                  <div key={caller.name} className="py-2 flex justify-between text-xs tabular-nums">
                    <span className="font-medium text-[#0B1526] dark:text-[#E2E8F0]">
                      {caller.name}
                    </span>
                    <span className="font-mono text-[#52647D] dark:text-[#94A3B8]">
                      {caller.count} calls · {formatDuration(caller.seconds)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Speed Dial Manager */}
        {activeModal === 'speedDial' && (
          <div className="space-y-3">
            <p className="text-xs text-[#52647D] dark:text-[#94A3B8]">
              Long-press digit 1 for voicemail, or long-press digits 2–9 on the Dialer keypad to call assigned contacts immediately.
            </p>
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
              {['2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <div key={digit} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center font-mono font-bold text-sm text-[#0B1526] dark:text-white shrink-0">
                    {digit}
                  </div>
                  <select
                    value={speedDial[digit] ?? ''}
                    onChange={(e) => onUpdateSpeedDial(digit, e.target.value || null)}
                    aria-label={`Speed dial contact for key ${digit}`}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                  >
                    <option value="">Unassigned</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Emergency Contacts */}
        {activeModal === 'emergency' && (
          <div className="space-y-4">
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
              {emergencyContacts.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                      {item.name}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8]">
                      {item.number} · {item.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onPlaceCall(item.number, settings.defaultAccountId || 'none');
                        onClose();
                      }}
                      className="min-w-[38px] min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center"
                      aria-label={`Call ${item.name}`}
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    {!item.id.startsWith('emg-') && (
                      <button
                        type="button"
                        onClick={() => onRemoveEmergency(item.id)}
                        className="min-w-[38px] min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#52647D] dark:text-[#94A3B8] hover:text-rose-500 flex items-center justify-center"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!emgName.trim() || !emgNumber.trim()) return;
                onAddEmergency(emgName.trim(), emgNumber.trim(), emgCat.trim() || 'Personal');
                setEmgName('');
                setEmgNumber('');
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A]"
            >
              <input
                type="text"
                required
                value={emgName}
                onChange={(e) => setEmgName(e.target.value)}
                placeholder="Name"
                className="h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm"
              />
              <input
                type="tel"
                required
                value={emgNumber}
                onChange={(e) => setEmgNumber(e.target.value)}
                placeholder="Number"
                className="h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
              <input
                type="text"
                value={emgCat}
                onChange={(e) => setEmgCat(e.target.value)}
                placeholder="Category (e.g. Family, Doctor)"
                className="sm:col-span-3 h-9 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs"
              />
            </form>
          </div>
        )}

        {/* Blocked Numbers */}
        {activeModal === 'blocked' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!blockInput.trim()) return;
                onAddBlocked(blockInput.trim(), blockLabel.trim() || undefined);
                setBlockInput('');
                setBlockLabel('');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="tel"
                required
                value={blockInput}
                onChange={(e) => setBlockInput(e.target.value)}
                placeholder="+880 17XX-XXXXXX"
                className="flex-1 h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono"
              />
              <input
                type="text"
                value={blockLabel}
                onChange={(e) => setBlockLabel(e.target.value)}
                placeholder="Reason (optional)"
                className="sm:w-40 h-10 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Block
              </button>
            </form>

            {blockedNumbers.length === 0 ? (
              <p className="text-xs text-[#52647D] dark:text-[#94A3B8] py-6 text-center">
                No blocked numbers yet.
              </p>
            ) : (
              <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
                {blockedNumbers.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-mono font-medium text-[#0B1526] dark:text-[#F1F5F9]">
                        {item.number}
                      </div>
                      {item.label && (
                        <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">{item.label}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBlocked(item.id)}
                      className="px-3 h-9 rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SIP Diagnostics */}
        {activeModal === 'diagnostics' && (
          <div className="space-y-2.5">
            {diagnosticChecks.map((check) => (
              <div
                key={check.name}
                className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-start gap-3"
              >
                {check.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                    {check.name}
                  </div>
                  <div className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
                    {check.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Open-Source Licences */}
        {activeModal === 'licences' && (
          <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] text-xs">
            {[
              { name: 'React & React DOM', licence: 'MIT License' },
              { name: 'Tailwind CSS', licence: 'MIT License' },
              { name: 'Lucide Icons', licence: 'ISC License' },
              { name: 'Vite & TypeScript', licence: 'MIT / Apache 2.0' },
              { name: 'Android Jetpack Compose & Room', licence: 'Apache License 2.0' },
              { name: 'Dagger Hilt & WorkManager', licence: 'Apache License 2.0' },
              { name: 'Linphone Android SDK (Blueprint)', licence: 'GNU GPLv3 / Commercial' },
            ].map((pkg) => (
              <div key={pkg.name} className="py-3 flex items-center justify-between gap-3">
                <span className="font-medium text-[#0B1526] dark:text-[#F1F5F9]">{pkg.name}</span>
                <span className="text-[#52647D] dark:text-[#94A3B8]">{pkg.licence}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
