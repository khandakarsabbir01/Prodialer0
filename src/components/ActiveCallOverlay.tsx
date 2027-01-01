import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  CircleDot,
  Grid3X3,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import type { ActiveCall, CallerIdMode } from '../types/prodialer';
import { playDtmfTone } from '../utils/audio';
import { formatDuration, getInitials } from '../utils/format';
import {
  detectIptspFromNumber,
  getOperatorBadgeGradient,
  getOperatorMonogram,
} from '../utils/bdIptspMatcher';

interface ActiveCallOverlayProps {
  call: ActiveCall;
  recordingAllowed: boolean;
  dtmfEnabled: boolean;
  ringTimerEnabled: boolean;
  callTimerEnabled: boolean;
  callerIdMode: CallerIdMode;
  onAnswer: () => void;
  onReject: () => void;
  onHangup: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onToggleHold: () => void;
  onToggleBluetooth: () => void;
  onToggleRecording: () => void;
  onDtmf?: (digit: string) => void;
}

const IN_CALL_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function ActiveCallOverlay({
  call,
  recordingAllowed,
  dtmfEnabled,
  ringTimerEnabled,
  callTimerEnabled,
  callerIdMode,
  onAnswer,
  onReject,
  onHangup,
  onToggleMute,
  onToggleSpeaker,
  onToggleHold,
  onToggleBluetooth,
  onToggleRecording,
  onDtmf,
}: ActiveCallOverlayProps) {
  const [elapsed, setElapsed] = useState(0);
  const [ringElapsed, setRingElapsed] = useState(0);
  const [showDtmf, setShowDtmf] = useState(false);
  const [dtmfBuffer, setDtmfBuffer] = useState('');

  useEffect(() => {
    const tick = () => {
      if (call.phase === 'active' && call.startedAt) {
        setElapsed(Math.max(0, Math.floor((Date.now() - call.startedAt) / 1000)));
      } else {
        setRingElapsed(Math.max(0, Math.floor((Date.now() - call.ringStartedAt) / 1000)));
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [call.phase, call.startedAt, call.ringStartedAt]);

  const handleDtmf = (digit: string) => {
    if (dtmfEnabled) playDtmfTone(digit);
    onDtmf?.(digit);
    setDtmfBuffer((prev) => (prev + digit).slice(-14));
  };

  const isRinging = call.phase === 'ringing';
  const isActive = call.phase === 'active';
  const iptspMatch = useMemo(() => detectIptspFromNumber(call.phoneNumber), [call.phoneNumber]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#0B1220] text-white flex flex-col items-center justify-between p-6 sm:p-10"
      role="dialog"
      aria-modal="true"
      aria-label={isRinging ? 'Incoming call' : 'Active call'}
    >
      {/* Ambient Glassmorphism Backdrop Orbs */}
      <div
        className="pointer-events-none absolute -top-24 -left-16 w-80 h-80 rounded-full blur-3xl opacity-45"
        style={{
          background: isRinging
            ? 'radial-gradient(circle, rgba(16,185,129,0.55) 0%, rgba(59,130,246,0.18) 65%, transparent 100%)'
            : 'radial-gradient(circle, rgba(59,130,246,0.6) 0%, rgba(20,35,61,0.18) 70%, transparent 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 -right-20 w-96 h-96 rounded-full blur-3xl opacity-40"
        style={{
          background: isRinging
            ? 'radial-gradient(circle, rgba(244,63,94,0.34) 0%, rgba(59,130,246,0.22) 60%, transparent 100%)'
            : 'radial-gradient(circle, rgba(96,165,250,0.38) 0%, rgba(16,185,129,0.18) 65%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      {/* Top Route Info & Caller Identity */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center pt-5">
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/8 border border-white/14 backdrop-blur-md text-xs font-medium tracking-wide text-[#CBD5E1]">
          <span>{call.direction === 'incoming' ? 'Incoming' : 'Outgoing'}</span>
          <span className="opacity-50">·</span>
          <span className="text-white font-semibold">{call.accountLabel}</span>
          {call.failoverPath && call.failoverPath.length > 1 && (
            <>
              <span className="opacity-50">·</span>
              <span>Failover ({call.failoverPath.join(' → ')})</span>
            </>
          )}
        </div>

        {/* Frosted Avatar Frame with gentle ringing halo */}
        <div className="relative mt-9 mb-6 flex items-center justify-center">
          {isRinging && (
            <div
              className="pd-ring-halo absolute inset-[-14px] rounded-[38px] border border-emerald-400/35 bg-emerald-500/12 pointer-events-none"
              aria-hidden="true"
            />
          )}
          <div className="relative w-26 h-26 rounded-[30px] bg-gradient-to-br from-white/16 to-white/6 border border-white/22 backdrop-blur-lg shadow-[0_18px_42px_-16px_rgba(2,6,23,0.8),inset_0_1px_0_rgba(255,255,255,0.28)] flex items-center justify-center text-3xl font-bold tracking-tight text-white">
            {getInitials(call.callerName)}
          </div>
        </div>

        <h2 className="text-[26px] sm:text-3xl font-bold tracking-tight text-white drop-shadow-xs">
          {callerIdMode === 'minimal' ? call.phoneNumber : call.callerName}
        </h2>
        {callerIdMode !== 'minimal' && (
          <p className="text-base font-mono tabular-nums text-[#AAB7CC] mt-1.5">
            {call.phoneNumber}
          </p>
        )}

        {iptspMatch.status !== 'none' && (
          <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/10 border border-blue-400/30 backdrop-blur-md text-left max-w-[300px]">
            <span
              className={`w-6 h-6 rounded-lg bg-gradient-to-br ${
                iptspMatch.status === 'matched' && iptspMatch.operator
                  ? getOperatorBadgeGradient(iptspMatch.operator.companyId)
                  : iptspMatch.status === 'ambiguous'
                  ? 'from-amber-500 to-orange-500'
                  : 'from-slate-500 to-slate-600'
              } text-white text-[9px] font-bold flex items-center justify-center shrink-0`}
            >
              {iptspMatch.status === 'matched' && iptspMatch.operator ? (
                getOperatorMonogram(iptspMatch.operator.companyName)
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[11px] font-bold text-white truncate">
                {iptspMatch.status === 'matched' && iptspMatch.operator
                  ? iptspMatch.operator.companyName
                  : iptspMatch.status === 'ambiguous'
                  ? 'Ambiguous Operator'
                  : 'Unknown Operator'}
              </div>
              <div className="text-[10px] font-mono text-blue-200/90 truncate">
                {iptspMatch.operatorType}
                {iptspMatch.matchedPrefix ? ` · ${iptspMatch.matchedPrefix}` : ''}
              </div>
            </div>
          </div>
        )}

        <div
          className={`mt-4 inline-flex items-center px-4 py-1.5 rounded-full text-sm font-mono tabular-nums border backdrop-blur-md min-h-[34px] ${
            isRinging
              ? 'bg-emerald-500/14 border-emerald-400/30 text-emerald-200'
              : call.hold
              ? 'bg-amber-500/14 border-amber-400/30 text-amber-200'
              : 'bg-blue-500/14 border-blue-400/30 text-[#93C5FD]'
          }`}
        >
          {isRinging
            ? ringTimerEnabled
              ? `Ringing · ${formatDuration(ringElapsed)}`
              : 'Ringing...'
            : call.phase === 'connecting'
            ? ringTimerEnabled
              ? `Connecting · ${formatDuration(ringElapsed)}`
              : 'Connecting...'
            : call.hold
            ? callTimerEnabled
              ? `On Hold · ${formatDuration(elapsed)}`
              : 'On Hold'
            : callTimerEnabled
            ? formatDuration(elapsed)
            : 'Connected'}
        </div>

        {call.recording && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-rose-300 font-medium">
            <CircleDot className="w-3.5 h-3.5" />
            Recording active
          </div>
        )}

        {call.accountKind === 'sip' && call.isNativeCall && isActive && (() => {
          const stateMap: Record<string, string> = {
            two_way: 'Two-Way',
            tx_only: 'TX Only',
            rx_only: 'RX Only',
            no_audio: 'No Audio',
            hold: 'Hold',
            muted: 'Muted',
            codec_error: 'Codec Error',
            mic_error: 'Mic Error',
            speaker_error: 'Speaker Error',
            connecting: 'Negotiating',
          };
          const label = stateMap[call.audioState ?? 'connecting'] ?? 'Audio';
          const warn =
            call.audioState === 'tx_only' ||
            call.audioState === 'rx_only' ||
            call.audioState === 'no_audio' ||
            call.audioState === 'codec_error' ||
            call.audioState === 'speaker_error' ||
            call.algDetected;
          return (
            <div className="mt-3 px-3.5 py-2 rounded-2xl bg-white/6 border border-white/12 backdrop-blur-md flex flex-col items-center gap-0.5 text-[11px] font-mono tabular-nums">
              <div className={warn ? 'text-amber-300' : 'text-emerald-300'}>
                {call.audioCodec || 'G.711'} · {label}
                {typeof call.rtpTxPackets === 'number' || typeof call.rtpRxPackets === 'number'
                  ? ` · TX ${call.rtpTxPackets ?? 0} / RX ${call.rtpRxPackets ?? 0}`
                  : ''}
                {call.natMode ? ` · ${call.natMode.toUpperCase()}` : ''}
                {call.algDetected ? ' · SIP ALG' : ''}
              </div>
              {call.audioFailureReason && (
                <div className="text-[10px] font-sans text-amber-200/90 max-w-[300px] leading-snug">
                  {call.audioFailureReason}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Middle Frosted Glass Controls or DTMF */}
      <div className="relative z-10 w-full max-w-sm">
        {isActive ? (
          showDtmf ? (
            <div className="pd-animate-in rounded-3xl bg-white/8 border border-white/16 backdrop-blur-lg shadow-[0_16px_40px_-16px_rgba(2,6,23,0.75)] p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-sm tracking-widest text-white min-h-[20px]">
                  {dtmfBuffer || 'DTMF Keypad'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowDtmf(false)}
                  className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#AAB7CC] hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close keypad"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {IN_CALL_DIGITS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDtmf(d)}
                    className="h-12 rounded-2xl bg-white/8 hover:bg-white/16 border border-white/14 active:scale-95 text-white font-mono text-lg font-semibold transition-transform duration-150"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <CallControlButton
                active={call.muted}
                label="Mute"
                onClick={onToggleMute}
                icon={call.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              />
              <CallControlButton
                active={call.speaker}
                label="Speaker"
                onClick={onToggleSpeaker}
                icon={<Volume2 className="w-5 h-5" />}
              />
              <CallControlButton
                active={call.bluetooth}
                label={call.bluetooth ? 'BT On' : call.bluetoothAvailable ? 'BT Ready' : 'Bluetooth'}
                onClick={onToggleBluetooth}
                icon={<Bluetooth className="w-5 h-5" />}
              />
              <CallControlButton
                active={call.hold}
                label={call.hold ? 'Resume' : 'Hold'}
                onClick={onToggleHold}
                icon={call.hold ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
              />
              <CallControlButton
                active={false}
                label="Keypad"
                onClick={() => setShowDtmf(true)}
                icon={<Grid3X3 className="w-5 h-5" />}
              />
              <CallControlButton
                active={call.recording}
                disabled={!recordingAllowed}
                label={recordingAllowed ? 'Record' : 'Rec Off'}
                onClick={onToggleRecording}
                icon={<CircleDot className="w-5 h-5" />}
              />
            </div>
          )
        ) : (
          <div className="h-24" />
        )}
      </div>

      {/* Bottom Glass Answer / Reject / End Call Bar */}
      <div className="relative z-10 w-full max-w-sm pb-5">
        {isRinging ? (
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={onReject}
              className="pd-glass-btn-danger h-15 rounded-2xl text-white font-semibold flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.96] cursor-pointer select-none touch-manipulation"
            >
              <PhoneOff className="w-5 h-5" />
              Reject
            </button>
            <button
              type="button"
              onClick={onAnswer}
              className="pd-glass-btn-success h-15 rounded-2xl text-white font-semibold flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.96] cursor-pointer select-none touch-manipulation"
            >
              <Phone className="w-5 h-5" />
              Answer
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onHangup}
            className="pd-glass-btn-danger w-full h-15 rounded-2xl text-white font-semibold flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.97] cursor-pointer select-none touch-manipulation"
          >
            <PhoneOff className="w-5 h-5" />
            End Call
          </button>
        )}
      </div>
    </div>
  );
}

interface CallControlButtonProps {
  active: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
}

function CallControlButton({
  active,
  disabled,
  label,
  onClick,
  icon,
}: CallControlButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`h-[76px] rounded-2xl flex flex-col items-center justify-center gap-1.5 border backdrop-blur-md transition-transform duration-150 active:scale-[0.95] disabled:opacity-35 cursor-pointer select-none touch-manipulation ${
        active
          ? 'pd-glass-btn-primary text-white border-white/30'
          : 'bg-white/8 border-white/14 text-white/90 hover:bg-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
      }`}
    >
      {icon}
      <span className="text-[11px] font-medium">{label}</span>
    </button>
  );
}
