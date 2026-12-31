import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { SipAccount, SipCallMode, TransportProtocol } from '../types/prodialer';

export type SipAccountDraft = Omit<
  SipAccount,
  'id' | 'shortLabel' | 'status' | 'sessionId' | 'lastRegisteredAt' | 'lastError'
>;

interface SipAccountModalProps {
  open: boolean;
  editing: SipAccount | null;
  nextPriority: number;
  onClose: () => void;
  onSaveDraft: (draft: SipAccountDraft) => void;
  onUpdateAccount: (account: SipAccount) => void;
}

export function SipAccountModal({
  open,
  editing,
  nextPriority,
  onClose,
  onSaveDraft,
  onUpdateAccount,
}: SipAccountModalProps) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [domain, setDomain] = useState('');
  const [port, setPort] = useState('5060');
  const [outboundProxy, setOutboundProxy] = useState('');
  const [transport, setTransport] = useState<TransportProtocol>('UDP');
  const [callMode, setCallMode] = useState<SipCallMode>('both');
  const [password, setPassword] = useState('');
  const [stunServer, setStunServer] = useState('stun:stun.l.google.com:19302');
  const [turnServer, setTurnServer] = useState('');
  const [turnUsername, setTurnUsername] = useState('');
  const [turnPassword, setTurnPassword] = useState('');
  const [showAdvancedNat, setShowAdvancedNat] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setShowPassword(false);
    setShowAdvancedNat(false);
    setError('');
    if (editing) {
      setName(editing.name);
      setUsername(editing.username);
      setAuthUsername(editing.authUsername ?? '');
      setDomain(editing.domain);
      setPort(String(editing.port || 5060));
      setOutboundProxy(
        editing.serverProxy && editing.serverProxy !== editing.domain ? editing.serverProxy : ''
      );
      setTransport(editing.transport);
      setCallMode(editing.callMode ?? 'both');
      setPassword(editing.password);
      setStunServer(editing.stunServer || 'stun:stun.l.google.com:19302');
      setTurnServer(editing.turnServer ?? '');
      setTurnUsername(editing.turnUsername ?? '');
      setTurnPassword(editing.turnPassword ?? '');
    } else {
      setName('');
      setUsername('');
      setAuthUsername('');
      setDomain('');
      setPort('5060');
      setOutboundProxy('');
      setTransport('UDP');
      setCallMode('both');
      setPassword('');
      setStunServer('stun:stun.l.google.com:19302');
      setTurnServer('');
      setTurnUsername('');
      setTurnPassword('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleTransportSelect = (proto: TransportProtocol) => {
    setTransport(proto);
    if (proto === 'TLS' && port === '5060') {
      setPort('5061');
    } else if (proto !== 'TLS' && port === '5061') {
      setPort('5060');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUser = username.trim();
    const cleanDomain = domain.trim();
    const portNum = Number(port);

    if (!cleanName || !cleanUser || !cleanDomain) {
      setError('Display Name, SIP Username, and Server / Domain are required.');
      return;
    }
    if (Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      setError('Port must be between 1 and 65535.');
      return;
    }

    const proxy = outboundProxy.trim() || cleanDomain;
    const cleanAuth = authUsername.trim() || undefined;

    const cleanStun = stunServer.trim() || 'stun:stun.l.google.com:19302';
    const cleanTurn = turnServer.trim() || undefined;
    const cleanTurnUser = turnUsername.trim() || undefined;
    const cleanTurnPass = turnPassword || undefined;

    if (editing) {
      onUpdateAccount({
        ...editing,
        name: cleanName,
        username: cleanUser,
        authUsername: cleanAuth,
        domain: cleanDomain,
        serverProxy: proxy,
        port: portNum,
        transport,
        callMode,
        password,
        stunServer: cleanStun,
        turnServer: cleanTurn,
        turnUsername: cleanTurnUser,
        turnPassword: cleanTurnPass,
      });
    } else {
      onSaveDraft({
        name: cleanName,
        username: cleanUser,
        authUsername: cleanAuth,
        domain: cleanDomain,
        serverProxy: proxy,
        port: portNum,
        transport,
        callMode,
        password,
        stunServer: cleanStun,
        turnServer: cleanTurn,
        turnUsername: cleanTurnUser,
        turnPassword: cleanTurnPass,
        backupProxy: '',
        priority: nextPriority,
        enabled: true,
        supportsSms: false,
      });
    }
    onClose();
  };

  const inputClass =
    'w-full h-[54px] px-4 rounded-2xl bg-white dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[15px] text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#64748B] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[var(--pd-accent)] focus:ring-2 focus:ring-[var(--pd-accent)]/20 transition-colors';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Edit SIP Account' : 'Add SIP Account'}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[400px] bg-white dark:bg-[#0C1424] rounded-[28px] p-5 sm:p-6 shadow-2xl border border-[#E2E8F0] dark:border-[#1E2E4A] max-h-[90vh] overflow-y-auto space-y-3.5"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Display Name (e.g. Office, Personal SIP)"
          aria-label="Display Name"
          className={inputClass}
          required
        />

        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="SIP Username / Extension"
          aria-label="SIP Username / Extension"
          className={inputClass}
          required
        />

        <input
          type="text"
          value={authUsername}
          onChange={(e) => setAuthUsername(e.target.value)}
          placeholder="Auth Username (optional, defaults to username)"
          aria-label="Auth Username"
          className={inputClass}
        />

        <div className="grid grid-cols-12 gap-3 pt-1">
          <div className="col-span-8">
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="Server / Domain"
              aria-label="Server / Domain"
              className={inputClass}
              required
            />
          </div>
          <div className="col-span-4 relative">
            <label
              htmlFor="sip-modal-port"
              className="absolute -top-2 left-3 px-1 bg-white dark:bg-[#0C1424] text-[11px] font-medium text-[#52647D] dark:text-[#94A3B8]"
            >
              Port
            </label>
            <input
              id="sip-modal-port"
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
              required
            />
          </div>
        </div>

        <input
          type="text"
          value={outboundProxy}
          onChange={(e) => setOutboundProxy(e.target.value)}
          placeholder="Provider Outbound Proxy (optional, leave blank)"
          aria-label="Provider Outbound Proxy"
          className={inputClass}
        />

        <div className="pt-1 space-y-2">
          <div className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8] px-1">
            Transport (no auto-fallback)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['UDP', 'TCP', 'TLS'] as TransportProtocol[]).map((proto) => {
              const active = transport === proto;
              return (
                <button
                  key={proto}
                  type="button"
                  onClick={() => handleTransportSelect(proto)}
                  className={`h-11 rounded-2xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--pd-accent)] text-white shadow-sm'
                      : 'bg-[#F4F7FB] dark:bg-[#111D33] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EBF1F8] dark:hover:bg-[#172744]'
                  }`}
                >
                  {proto}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1 space-y-2">
          <div className="text-xs font-medium text-[#52647D] dark:text-[#94A3B8] px-1">
            Call Direction Mode
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'both', label: 'Both' },
                { id: 'incoming_only', label: 'Receive Only' },
                { id: 'outgoing_only', label: 'Call Only' },
              ] as { id: SipCallMode; label: string }[]
            ).map((m) => {
              const active = callMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCallMode(m.id)}
                  className={`h-11 px-1.5 rounded-2xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--pd-accent)] text-white shadow-sm'
                      : 'bg-[#F4F7FB] dark:bg-[#111D33] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EBF1F8] dark:hover:bg-[#172744]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative pt-1">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="SIP Password"
            aria-label="SIP Password"
            className={`${inputClass} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label="Toggle password visibility"
            className="absolute right-2 top-1/2 -translate-y-1/2 mt-0.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#52647D] dark:text-[#94A3B8] hover:text-[#0B1526] dark:hover:text-white"
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowAdvancedNat((v) => !v)}
            className="text-xs font-semibold text-[var(--pd-accent)] hover:underline px-1"
          >
            {showAdvancedNat ? 'Hide STUN / TURN (NAT Settings)' : 'STUN / TURN (NAT Settings)'}
          </button>
          {showAdvancedNat && (
            <div className="mt-2.5 space-y-2.5">
              <input
                type="text"
                value={stunServer}
                onChange={(e) => setStunServer(e.target.value)}
                placeholder="STUN Server (e.g. stun:stun.l.google.com:19302)"
                aria-label="STUN Server"
                className={inputClass}
              />
              <input
                type="text"
                value={turnServer}
                onChange={(e) => setTurnServer(e.target.value)}
                placeholder="TURN Server (optional, turn:host:3478)"
                aria-label="TURN Server"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={turnUsername}
                  onChange={(e) => setTurnUsername(e.target.value)}
                  placeholder="TURN User"
                  aria-label="TURN Username"
                  className={inputClass}
                />
                <input
                  type="password"
                  value={turnPassword}
                  onChange={(e) => setTurnPassword(e.target.value)}
                  placeholder="TURN Pass"
                  aria-label="TURN Password"
                  className={inputClass}
                />
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] px-1 leading-snug">
                STUN runs directly on the RTP port for two-way audio. TURN credentials are stored for future relay support.
              </p>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400 px-1">{error}</p>
        )}

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-12 rounded-full border border-[#CBD5E1] dark:border-[#334155] text-[15px] font-semibold text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-12 rounded-full bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-[15px] font-semibold transition-colors"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
