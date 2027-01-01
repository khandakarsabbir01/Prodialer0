import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mic,
  Pencil,
  PhoneCall,
  PhoneIncoming,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react';
import type {
  NetworkEvent,
  NetworkSnapshot,
  RoutingRules,
  SipAccount,
  SipEventLog,
  SipRegistrationStatus,
} from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { SipAccountModal } from './SipAccountModal';
import { NetworkMonitorCard } from './NetworkMonitorCard';
import { playRingtoneBurst } from '../utils/audio';
import { redactLogText } from '../utils/security';

interface SipViewProps {
  t: Translations;
  lang: 'en' | 'bn';
  sipAccounts: SipAccount[];
  routingRules: RoutingRules;
  networkSnapshot: NetworkSnapshot;
  networkEvents: NetworkEvent[];
  sipLogs: SipEventLog[];
  redactSensitiveLogs: boolean;
  onAddSip: (
    data: Omit<
      SipAccount,
      'id' | 'shortLabel' | 'status' | 'sessionId' | 'lastRegisteredAt' | 'lastError'
    >
  ) => void;
  onUpdateSip: (account: SipAccount) => void;
  onDeleteSip: (id: string) => void;
  onToggleEnableSip: (id: string) => void;
  onRegisterSip: (id: string) => void;
  onUnregisterSip: (id: string) => void;
  onMarkSipFailed: (id: string) => void;
  onUpdateRouting: (rules: RoutingRules) => void;
  onTestFailover: () => void;
  onTestIncomingCall: (accountId: string) => void;
  onTestOutgoingCall: (accountId: string) => void;
  onRefreshNetwork: () => void;
  onClearLogs: () => void;
  onLogEvent?: (
    level: SipEventLog['level'],
    source: SipEventLog['source'],
    message: string,
    accountName?: string
  ) => void;
}

export function SipView({
  t,
  lang,
  sipAccounts,
  routingRules,
  networkSnapshot,
  networkEvents,
  sipLogs,
  redactSensitiveLogs,
  onAddSip,
  onUpdateSip,
  onDeleteSip,
  onToggleEnableSip,
  onRegisterSip,
  onUnregisterSip,
  onMarkSipFailed,
  onUpdateRouting,
  onTestFailover,
  onTestIncomingCall,
  onTestOutgoingCall,
  onRefreshNetwork,
  onClearLogs,
  onLogEvent,
}: SipViewProps) {
  const isBn = lang === 'bn';
  const [activeSubTab, setActiveSubTab] = useState<'accounts' | 'routing' | 'logs'>('accounts');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SipAccount | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Real Audio Test (Speaker chime + Microphone input level check)
  const [audioTestState, setAudioTestState] = useState<{
    running: boolean;
    micLevel: number;
    status: string | null;
    ok?: boolean;
  }>({ running: false, micLevel: 0, status: null });
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioTestTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopAudioTest = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioTestTimerRef.current !== null) {
      window.clearTimeout(audioTestTimerRef.current);
      audioTestTimerRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopAudioTest();
  }, []);

  const runAudioTest = async (accountName?: string) => {
    stopAudioTest();
    // 1. Speaker chime test
    playRingtoneBurst('modern');
    setAudioTestState({
      running: true,
      micLevel: 0,
      status: isBn
        ? 'স্পিকার টোন বাজছে ও মাইক্রোফোন পরীক্ষা চলছে...'
        : 'Playing test chime & checking microphone...',
    });

    if (!navigator.mediaDevices?.getUserMedia) {
      setAudioTestState({
        running: false,
        micLevel: 0,
        ok: true,
        status: isBn
          ? 'স্পিকার টোন বেজেছে (এই ব্রাউজারে মাইক লেভেল টেস্ট সাপোর্ট নেই)।'
          : 'Speaker chime played (mic level meter unavailable in this environment).',
      });
      onLogEvent?.('info', 'audio', 'Speaker chime tested; mic API unavailable', accountName);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let peak = 0;

      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i];
        const avg = Math.min(100, Math.round((sum / data.length / 128) * 100));
        if (avg > peak) peak = avg;
        setAudioTestState((prev) => ({ ...prev, micLevel: avg }));
        rafRef.current = requestAnimationFrame(sample);
      };
      sample();

      audioTestTimerRef.current = window.setTimeout(() => {
        stopAudioTest();
        const ok = peak >= 2;
        setAudioTestState({
          running: false,
          micLevel: peak,
          ok,
          status: ok
            ? isBn
              ? `অডিও টেস্ট সফল (মাইক পিক: ${peak}%)`
              : `Audio test passed (mic peak: ${peak}%)`
            : isBn
              ? 'মাইক্রোফোন সক্রিয় আছে, তবে কোনো শব্দ শনাক্ত হয়নি।'
              : 'Microphone active, but low/no input detected. Speak louder and retry.',
        });
        onLogEvent?.(
          ok ? 'success' : 'warning',
          'audio',
          `Audio test finished (mic peak ${peak}%)`,
          accountName
        );
      }, 3200);
    } catch {
      setAudioTestState({
        running: false,
        micLevel: 0,
        ok: false,
        status: isBn
          ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি। ফোনের সেটিংস থেকে Microphone Allow করুন।'
          : 'Microphone permission denied. Allow Microphone access to test two-way audio.',
      });
      onLogEvent?.('error', 'audio', 'Audio test failed: microphone permission denied', accountName);
    }
  };

  const sortedAccounts = [...sipAccounts].sort((a, b) => a.priority - b.priority);

  const renderStatus = (status: SipRegistrationStatus, latencyMs?: number | null) => {
    switch (status) {
      case 'registered':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isBn ? 'অনলাইন' : 'Online'}
            {latencyMs ? ` · ${latencyMs}ms` : ''}
          </span>
        );
      case 'registering':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {isBn ? 'চেক হচ্ছে' : 'Checking'}
          </span>
        );
      case 'connecting':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {isBn ? 'সংযুক্ত হচ্ছে' : 'Connecting'}
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5" />
            {isBn ? 'সার্ভার ডাউন' : 'Server Down'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
            <WifiOff className="w-3.5 h-3.5" />
            {isBn ? 'অফলাইন' : 'Offline'}
          </span>
        );
    }
  };

  const openAdd = () => {
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (acc: SipAccount) => {
    setEditing(acc);
    setShowForm(true);
  };

  const primaryAcc = sipAccounts.find((a) => a.id === routingRules.primarySipId);
  const secondaryAcc = sipAccounts.find((a) => a.id === routingRules.secondarySipId);
  const backupAcc = sipAccounts.find((a) => a.id === routingRules.backupSipId);

  const registeredCount = sipAccounts.filter((a) => a.status === 'registered').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {isBn ? 'SIP কন্ট্রোল সেন্টার' : 'SIP Control Center'}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {registeredCount} of {sipAccounts.length} registered · Unique session lock active
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="pd-glass-btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-white text-xs font-semibold transition-transform duration-150 active:scale-[0.97] whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {t.sip.addAccount}
        </button>
      </div>

      {/* Live Network Monitor */}
      <NetworkMonitorCard
        lang={lang}
        snapshot={networkSnapshot}
        networkEvents={networkEvents}
        sipAccounts={sipAccounts}
        onRefresh={onRefreshNetwork}
        compact
      />

      {/* Live Audio Test Banner */}
      {(audioTestState.running || audioTestState.status) && (
        <div
          className={`pd-glass rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            audioTestState.running
              ? 'border-[var(--pd-accent)]/40'
              : audioTestState.ok
                ? 'border-emerald-500/40'
                : 'border-rose-500/40'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Mic
              className={`w-4 h-4 shrink-0 ${
                audioTestState.running
                  ? 'text-[var(--pd-accent)] animate-pulse'
                  : audioTestState.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
              }`}
            />
            <span className="text-xs font-medium text-[#0B1526] dark:text-[#F1F5F9]">
              {audioTestState.status}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${Math.min(100, audioTestState.micLevel)}%` }}
              />
            </div>
            {audioTestState.running && (
              <button
                type="button"
                onClick={() => {
                  stopAudioTest();
                  setAudioTestState({ running: false, micLevel: 0, status: null });
                }}
                className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                {isBn ? 'বন্ধ' : 'Stop'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="pd-glass flex items-center gap-1 p-1 rounded-2xl max-w-lg">
        <button
          type="button"
          onClick={() => setActiveSubTab('accounts')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'accounts'
              ? 'pd-glass-btn-primary text-white'
              : 'text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white'
          }`}
        >
          {t.sip.accountsTab}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('routing')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'routing'
              ? 'pd-glass-btn-primary text-white'
              : 'text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white'
          }`}
        >
          {t.sip.routingTab}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('logs')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            activeSubTab === 'logs'
              ? 'pd-glass-btn-primary text-white'
              : 'text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white'
          }`}
        >
          {isBn ? `লগ (${sipLogs.length})` : `Logs (${sipLogs.length})`}
        </button>
      </div>

      {activeSubTab === 'accounts' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {sortedAccounts.map((acc) => {
            const busy = acc.status === 'connecting' || acc.status === 'registering';
            return (
              <article
                key={acc.id}
                className="pd-glass rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                        {acc.name}
                      </h2>
                      <div className="text-xs font-mono text-[#52647D] dark:text-[#94A3B8] truncate mt-0.5">
                        {acc.username}@{acc.domain}
                      </div>
                    </div>
                    <div className="shrink-0">{renderStatus(acc.status, acc.latencyMs)}</div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 pt-2 border-t border-[#D8E2EE] dark:border-[#1E2E4A] text-xs">
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Server / Proxy</div>
                      <div className="font-mono text-[#0B1526] dark:text-[#E2E8F0] truncate mt-0.5">
                        {acc.serverProxy}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Transport · Port</div>
                      <div className="font-mono tabular-nums text-[#0B1526] dark:text-[#E2E8F0] mt-0.5">
                        {acc.transport} · {acc.port}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">
                        {isBn ? 'সর্বশেষ রেজিস্ট্রেশন' : 'Last Registered'}
                      </div>
                      <div className="font-mono tabular-nums text-[#0B1526] dark:text-[#E2E8F0] truncate mt-0.5">
                        {acc.lastRegisteredAt
                          ? new Date(acc.lastRegisteredAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">
                        {isBn ? 'সার্ভার রেসপন্স' : 'Server Response'}
                      </div>
                      <div className="font-mono tabular-nums text-[#0B1526] dark:text-[#E2E8F0] truncate mt-0.5">
                        {acc.latencyMs ? `${acc.latencyMs} ms` : acc.lastError ? 'Error' : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Backup Proxy</div>
                      <div className="font-mono text-[#0B1526] dark:text-[#E2E8F0] truncate mt-0.5">
                        {acc.backupProxy || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Credentials</div>
                      <div className="inline-flex items-center gap-1 text-[#0B1526] dark:text-[#E2E8F0] mt-0.5">
                        <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        Protected
                      </div>
                    </div>
                  </div>

                  {acc.lastError && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                      {redactLogText(acc.lastError, redactSensitiveLogs)}
                    </div>
                  )}

                  {/* Per-account Diagnostics & Test Controls */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onTestIncomingCall(acc.id)}
                      className="pd-glass-subtle inline-flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:border-[var(--pd-accent)] cursor-pointer"
                    >
                      <PhoneIncoming className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {isBn ? 'ইনকামিং টেস্ট' : 'Incoming Test'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTestOutgoingCall(acc.id)}
                      className="pd-glass-subtle inline-flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:border-[var(--pd-accent)] cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-[var(--pd-accent)]" />
                      {isBn ? 'আউটগোয়িং টেস্ট' : 'Outgoing Test'}
                    </button>
                    <button
                      type="button"
                      disabled={audioTestState.running}
                      onClick={() => void runAudioTest(acc.name)}
                      className="pd-glass-subtle inline-flex items-center gap-1.5 px-3 h-8 rounded-xl text-[11px] font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:border-[var(--pd-accent)] disabled:opacity-45 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-amber-500" />
                      {isBn ? 'অডিও টেস্ট' : 'Audio Test'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
                  <div className="flex flex-wrap items-center gap-2">
                    {acc.status === 'registered' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onRegisterSip(acc.id)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {t.sip.reconnect}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUnregisterSip(acc.id)}
                          className="px-3 min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] whitespace-nowrap cursor-pointer"
                        >
                          {t.sip.unregister}
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkSipFailed(acc.id)}
                          className="px-3 min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap cursor-pointer"
                        >
                          Test Drop
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={!acc.enabled || busy}
                        onClick={() => onRegisterSip(acc.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                        {acc.status === 'failed' ? t.sip.reconnect : t.sip.register}
                      </button>
                    )}

                    <label className="inline-flex items-center gap-1.5 text-xs text-[#52647D] dark:text-[#94A3B8] cursor-pointer ml-1 select-none">
                      <input
                        type="checkbox"
                        checked={acc.enabled}
                        onChange={() => onToggleEnableSip(acc.id)}
                        className="accent-[#2563EB] w-4 h-4"
                      />
                      Enabled
                    </label>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      className="min-w-[38px] min-h-[38px] rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white cursor-pointer"
                      aria-label={`Edit ${acc.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === acc.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSip(acc.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 min-h-[38px] rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(acc.id)}
                        className="min-w-[38px] min-h-[38px] rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        aria-label={`Delete ${acc.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeSubTab === 'routing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="pd-glass lg:col-span-7 rounded-3xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                Failover Chain & Call Forwarding
              </h2>
              <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-1">
                Automatic switching strictly follows your approved account order. Server-side forwarding requires provider SIP support.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Primary SIP
                </label>
                <select
                  value={routingRules.primarySipId}
                  onChange={(e) =>
                    onUpdateRouting({ ...routingRules, primarySipId: e.target.value })
                  }
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                >
                  {sipAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Secondary SIP
                </label>
                <select
                  value={routingRules.secondarySipId}
                  onChange={(e) =>
                    onUpdateRouting({ ...routingRules, secondarySipId: e.target.value })
                  }
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                >
                  {sipAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Backup SIP
                </label>
                <select
                  value={routingRules.backupSipId}
                  onChange={(e) =>
                    onUpdateRouting({ ...routingRules, backupSipId: e.target.value })
                  }
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                >
                  {sipAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
              <ToggleRow
                label="Automatic SIP Failover"
                description="Switch to Secondary or Backup SIP when Primary is offline or fails."
                checked={routingRules.autoFailover}
                onChange={(v) => onUpdateRouting({ ...routingRules, autoFailover: v })}
              />
              <ToggleRow
                label="Prevent Duplicate Registration"
                description="Hold a unique Mutex session lock per SIP account so accounts never register twice."
                checked={routingRules.preventDuplicateRegistration}
                onChange={(v) =>
                  onUpdateRouting({ ...routingRules, preventDuplicateRegistration: v })
                }
              />
              <ToggleRow
                label="Automatic Connection Recovery"
                description="Re-register enabled SIP accounts when Wi-Fi or mobile data reconnects."
                checked={routingRules.recoverOnReconnect}
                onChange={(v) => onUpdateRouting({ ...routingRules, recoverOnReconnect: v })}
              />
              <ToggleRow
                label="Forward When All SIP Offline"
                description="Route incoming calls to a backup SIM/PSTN number if supported by your provider."
                checked={routingRules.forwardWhenOffline}
                onChange={(v) => onUpdateRouting({ ...routingRules, forwardWhenOffline: v })}
              />
            </div>

            {routingRules.forwardWhenOffline && (
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Offline Forwarding Number
                </label>
                <input
                  type="tel"
                  value={routingRules.forwardNumber}
                  onChange={(e) =>
                    onUpdateRouting({ ...routingRules, forwardNumber: e.target.value })
                  }
                  className="w-full max-w-xs h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
            )}
          </section>

          <section className="pd-glass lg:col-span-5 rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
                <h2 className="text-base font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  Active Failover Flow
                </h2>
              </div>

              <div className="space-y-2.5">
                {[
                  { tier: 'Primary', acc: primaryAcc },
                  { tier: 'Secondary', acc: secondaryAcc },
                  { tier: 'Backup', acc: backupAcc },
                ].map((node, idx) => (
                  <div key={node.tier}>
                    <div className="pd-glass-subtle p-3.5 rounded-2xl flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8]">
                          {node.tier}
                        </div>
                        <div className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {node.acc?.name ?? 'Unassigned'}
                        </div>
                      </div>
                      {node.acc && renderStatus(node.acc.status)}
                    </div>
                    {idx < 2 && (
                      <div className="flex justify-center py-1 text-[#94A3B8]">
                        <ArrowRight className="w-4 h-4 rotate-90" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onTestFailover}
              className="pd-glass-btn-primary w-full h-12 rounded-2xl text-white text-sm font-semibold transition-transform duration-150 active:scale-[0.98] cursor-pointer"
            >
              {t.sip.testFailover}
            </button>
          </section>
        </div>
      )}

      {activeSubTab === 'logs' && (
        <section className="pd-glass rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--pd-accent)]" />
              <h2 className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {isBn ? 'SIP ডায়াগনস্টিক্স ও এরর লগ' : 'SIP Diagnostics & Error Logs'}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {redactSensitiveLogs
                  ? isBn
                    ? 'সংবেদনশীল তথ্য গোপন রাখা হচ্ছে'
                    : 'Redaction ON'
                  : isBn
                    ? 'সম্পূর্ণ লগ দেখানো হচ্ছে'
                    : 'Redaction OFF'}
              </span>
              {sipLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="px-3 h-8 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  {isBn ? 'লগ মুছুন' : 'Clear Logs'}
                </button>
              )}
            </div>
          </div>

          {sipLogs.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-8 text-center">
              {isBn
                ? 'এখনো কোনো ইভেন্ট লগ রেকর্ড হয়নি।'
                : 'No SIP or network diagnostic events logged yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-900/8 dark:divide-white/10 max-h-[420px] overflow-y-auto pr-1">
              {sipLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold uppercase text-[10px] ${
                          log.level === 'error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : log.level === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : log.level === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--pd-accent)]'
                        }`}
                      >
                        {log.source}
                      </span>
                      {log.accountName && (
                        <span className="text-[11px] font-semibold text-[#0B1526] dark:text-[#E2E8F0]">
                          {log.accountName}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#334155] dark:text-[#CBD5E1] break-words">
                      {redactLogText(log.message, redactSensitiveLogs)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-[10px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <SipAccountModal
        open={showForm}
        editing={editing}
        nextPriority={sipAccounts.length + 1}
        onClose={() => {
          setShowForm(false);
          setEditing(null);
        }}
        onSaveDraft={onAddSip}
        onUpdateAccount={onUpdateSip}
      />
    </div>
  );
}

function ToggleRow({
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
        className="w-5 h-5 mt-0.5 accent-[#2563EB] shrink-0"
      />
    </label>
  );
}
