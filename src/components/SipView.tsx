import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type {
  RoutingRules,
  SipAccount,
  SipRegistrationStatus,
} from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { SipAccountModal } from './SipAccountModal';

interface SipViewProps {
  t: Translations;
  sipAccounts: SipAccount[];
  routingRules: RoutingRules;
  onAddSip: (data: Omit<SipAccount, 'id' | 'shortLabel' | 'status' | 'sessionId' | 'lastRegisteredAt' | 'lastError'>) => void;
  onUpdateSip: (account: SipAccount) => void;
  onDeleteSip: (id: string) => void;
  onToggleEnableSip: (id: string) => void;
  onRegisterSip: (id: string) => void;
  onUnregisterSip: (id: string) => void;
  onMarkSipFailed: (id: string) => void;
  onUpdateRouting: (rules: RoutingRules) => void;
  onTestFailover: () => void;
}

export function SipView({
  t,
  sipAccounts,
  routingRules,
  onAddSip,
  onUpdateSip,
  onDeleteSip,
  onToggleEnableSip,
  onRegisterSip,
  onUnregisterSip,
  onMarkSipFailed,
  onUpdateRouting,
  onTestFailover,
}: SipViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'accounts' | 'routing'>('accounts');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SipAccount | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedAccounts = [...sipAccounts].sort((a, b) => a.priority - b.priority);

  const renderStatus = (status: SipRegistrationStatus, latencyMs?: number | null) => {
    switch (status) {
      case 'registered':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Online{latencyMs ? ` · ${latencyMs}ms` : ''}
          </span>
        );
      case 'registering':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Checking
          </span>
        );
      case 'connecting':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Connecting
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5" />
            Server Down
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52647D] dark:text-[#94A3B8]">
            <WifiOff className="w-3.5 h-3.5" />
            Offline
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
            {t.sip.title}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {registeredCount} of {sipAccounts.length} registered · Unique session lock active
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.sip.addAccount}
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-xl max-w-md">
        <button
          type="button"
          onClick={() => setActiveSubTab('accounts')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'accounts'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white'
          }`}
        >
          {t.sip.accountsTab}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('routing')}
          className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeSubTab === 'routing'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white'
          }`}
        >
          {t.sip.routingTab}
        </button>
      </div>

      {activeSubTab === 'accounts' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {sortedAccounts.map((acc) => {
            const busy = acc.status === 'connecting' || acc.status === 'registering';
            return (
              <article
                key={acc.id}
                className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-5 flex flex-col justify-between gap-4"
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
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Mode</div>
                      <div className="font-semibold text-[#0B1526] dark:text-[#E2E8F0] mt-0.5">
                        {acc.callMode === 'incoming_only'
                          ? 'Receive Only'
                          : acc.callMode === 'outgoing_only'
                          ? 'Call Only'
                          : 'Both'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52647D] dark:text-[#94A3B8]">Session ID</div>
                      <div className="font-mono tabular-nums text-[#0B1526] dark:text-[#E2E8F0] truncate mt-0.5">
                        {acc.sessionId ?? 'None'}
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
                        Encrypted
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D8E2EE] dark:border-[#1E2E4A]">
                  <div className="flex flex-wrap items-center gap-2">
                    {acc.status === 'registered' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onUnregisterSip(acc.id)}
                          className="px-3 min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] whitespace-nowrap"
                        >
                          {t.sip.unregister}
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkSipFailed(acc.id)}
                          className="px-3 min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                        >
                          Test Drop
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={!acc.enabled || busy}
                        onClick={() => onRegisterSip(acc.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap"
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
                      className="min-w-[38px] min-h-[38px] rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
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
                        className="px-2.5 min-h-[38px] rounded-lg bg-rose-600 text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(acc.id)}
                        className="min-w-[38px] min-h-[38px] rounded-lg border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
      ) : (
        /* Routing & Failover Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-5 sm:p-6 space-y-5">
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

          <section className="lg:col-span-5 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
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
                    <div className="p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-between gap-2">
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
              className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
            >
              {t.sip.testFailover}
            </button>
          </section>
        </div>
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
