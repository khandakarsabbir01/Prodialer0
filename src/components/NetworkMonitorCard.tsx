import { Activity, Globe, RefreshCw, Signal, Wifi, WifiOff } from 'lucide-react';
import type { NetworkEvent, NetworkSnapshot, SipAccount } from '../types/prodialer';

interface NetworkMonitorCardProps {
  lang: 'en' | 'bn';
  snapshot: NetworkSnapshot;
  networkEvents: NetworkEvent[];
  sipAccounts: SipAccount[];
  onRefresh?: () => void;
  compact?: boolean;
}

export function NetworkMonitorCard({
  lang,
  snapshot,
  networkEvents,
  sipAccounts,
  onRefresh,
  compact = false,
}: NetworkMonitorCardProps) {
  const isBn = lang === 'bn';

  const registeredWithLatency = sipAccounts.filter(
    (a) => a.enabled && typeof a.latencyMs === 'number' && a.latencyMs > 0
  );
  const avgLatency =
    registeredWithLatency.length > 0
      ? Math.round(
          registeredWithLatency.reduce((sum, a) => sum + (a.latencyMs ?? 0), 0) /
            registeredWithLatency.length
        )
      : null;

  const qualityLabel = !snapshot.connected
    ? isBn
      ? 'অফলাইন'
      : 'Offline'
    : avgLatency !== null
      ? avgLatency < 120
        ? isBn
          ? 'চমৎকার'
          : 'Excellent'
        : avgLatency < 280
          ? isBn
            ? 'ভালো'
            : 'Good'
          : isBn
            ? 'ধীর'
            : 'Fair'
      : snapshot.rttMs
        ? snapshot.rttMs < 150
          ? isBn
            ? 'ভালো'
            : 'Good'
          : isBn
            ? 'মাঝারি'
            : 'Moderate'
        : isBn
          ? 'সংযুক্ত'
          : 'Connected';

  const qualityTone = !snapshot.connected
    ? 'text-rose-600 dark:text-rose-400'
    : avgLatency !== null && avgLatency >= 280
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  const typeLabel =
    snapshot.type === 'wifi'
      ? 'Wi-Fi'
      : snapshot.type === 'cellular'
        ? isBn
          ? 'মোবাইল ডেটা'
          : 'Mobile Data'
        : snapshot.type === 'ethernet'
          ? 'Ethernet'
          : snapshot.type === 'vpn'
            ? 'VPN'
            : snapshot.connected
              ? isBn
                ? 'অনলাইন'
                : 'Online'
              : isBn
                ? 'নেটওয়ার্ক নেই'
                : 'Disconnected';

  const NetworkIcon = !snapshot.connected
    ? WifiOff
    : snapshot.type === 'cellular'
      ? Signal
      : snapshot.type === 'wifi'
        ? Wifi
        : Globe;

  return (
    <section className="pd-glass rounded-3xl p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              snapshot.connected
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
            }`}
          >
            <NetworkIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
              {isBn ? 'নেটওয়ার্ক মনিটর' : 'Network Monitor'}
            </h2>
            <p className="text-[11px] text-[#52647D] dark:text-[#94A3B8] truncate">
              {typeLabel}
              {snapshot.metered ? (isBn ? ' · মিটার্ড' : ' · Metered') : ''}
              {snapshot.source === 'native' ? ' · Android' : ' · Browser'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-xs font-bold tabular-nums ${qualityTone}`}>
            {qualityLabel}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh network status"
              className="pd-glass-subtle w-8 h-8 rounded-xl flex items-center justify-center text-[#52647D] dark:text-[#CBD5E1] hover:text-[var(--pd-accent)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="pd-glass-subtle rounded-2xl p-3">
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'ইন্টারনেট' : 'Internet'}
          </div>
          <div
            className={`font-bold mt-0.5 ${
              snapshot.connected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {snapshot.connected
              ? isBn
                ? 'সংযুক্ত'
                : 'Connected'
              : isBn
                ? 'বিচ্ছিন্ন'
                : 'Offline'}
          </div>
        </div>

        <div className="pd-glass-subtle rounded-2xl p-3">
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'সংযোগ ধরন' : 'Transport'}
          </div>
          <div className="font-bold text-[#0B1526] dark:text-[#F1F5F9] mt-0.5 truncate">
            {typeLabel}
          </div>
        </div>

        <div className="pd-glass-subtle rounded-2xl p-3">
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'SIP ল্যাটেন্সি' : 'SIP Latency'}
          </div>
          <div className="font-mono font-bold tabular-nums text-[#0B1526] dark:text-[#F1F5F9] mt-0.5">
            {avgLatency !== null ? `${avgLatency} ms` : snapshot.rttMs ? `${snapshot.rttMs} ms` : '—'}
          </div>
        </div>

        <div className="pd-glass-subtle rounded-2xl p-3">
          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'ডাউনলিঙ্ক' : 'Downlink'}
          </div>
          <div className="font-mono font-bold tabular-nums text-[#0B1526] dark:text-[#F1F5F9] mt-0.5">
            {snapshot.downlinkMbps ? `${snapshot.downlinkMbps.toFixed(1)} Mbps` : '—'}
          </div>
        </div>
      </div>

      {!compact && networkEvents.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-900/8 dark:border-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#52647D] dark:text-[#94A3B8]">
            <Activity className="w-3.5 h-3.5" />
            {isBn ? 'সাম্প্রতিক নেটওয়ার্ক পরিবর্তন' : 'Recent Network Changes'}
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {networkEvents.slice(0, 6).map((evt) => (
              <div
                key={evt.id}
                className="flex items-center justify-between gap-2 text-[11px] py-1"
              >
                <span
                  className={`truncate font-medium ${
                    evt.connected
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {evt.detail}
                </span>
                <span className="font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  {new Date(evt.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
