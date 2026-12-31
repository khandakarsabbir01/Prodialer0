import { useEffect, useState } from 'react';
import {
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060B14]/98 text-[#F1F5F9] flex flex-col items-center justify-between p-6 sm:p-10"
      role="dialog"
      aria-modal="true"
      aria-label={call.phase === 'ringing' ? 'Incoming call' : 'Active call'}
    >
      {/* Top Route Info */}
      <div className="w-full max-w-md flex flex-col items-center text-center pt-4">
        <div className="text-xs font-medium tracking-wide text-[#94A3B8]">
          {call.direction === 'incoming' ? 'Incoming' : 'Outgoing'} · {call.accountLabel}
          {call.failoverPath && call.failoverPath.length > 1
            ? ` · Failover (${call.failoverPath.join(' → ')})`
            : ''}
        </div>

        <div className="w-24 h-24 rounded-3xl bg-[#111D33] border border-[#1E2E4A] flex items-center justify-center text-2xl font-bold text-white mt-8 mb-5">
          {getInitials(call.callerName)}
        </div>

        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          {callerIdMode === 'minimal' ? call.phoneNumber : call.callerName}
        </h2>
        {callerIdMode !== 'minimal' && (
          <p className="text-base font-mono tabular-nums text-[#94A3B8] mt-1.5">
            {call.phoneNumber}
          </p>
        )}

        <div className="mt-4 text-sm font-mono tabular-nums text-[#60A5FA] min-h-[24px]">
          {call.phase === 'ringing'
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
          <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-rose-400 font-medium">
            <CircleDot className="w-3.5 h-3.5" />
            Recording active
          </div>
        )}

        {call.accountKind === 'sip' && call.isNativeCall && call.phase === 'active' && (() => {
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
            <div className="mt-2.5 flex flex-col items-center gap-0.5 text-[11px] font-mono tabular-nums">
              <div className={warn ? 'text-amber-400' : 'text-emerald-400'}>
                {call.audioCodec || 'G.711'} · {label}
                {typeof call.rtpTxPackets === 'number' || typeof call.rtpRxPackets === 'number'
                  ? ` · TX ${call.rtpTxPackets ?? 0} / RX ${call.rtpRxPackets ?? 0}`
                  : ''}
                {call.natMode ? ` · ${call.natMode.toUpperCase()}` : ''}
                {call.algDetected ? ' · SIP ALG' : ''}
              </div>
              {call.audioFailureReason && (
                <div className="text-[10px] font-sans text-amber-300/90 max-w-[300px] leading-snug">
                  {call.audioFailureReason}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Middle Controls or DTMF */}
      {call.phase === 'active' ? (
        <div className="w-full max-w-sm">
          {showDtmf ? (
            <div className="bg-[#0C1424] border border-[#1E2E4A] rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-sm tracking-widest text-white min-h-[20px]">
                  {dtmfBuffer || 'DTMF Keypad'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowDtmf(false)}
                  className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#111D33]"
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
                    className="h-12 rounded-xl bg-[#111D33] hover:bg-[#1A2C4A] text-white font-mono text-lg font-semibold transition-colors"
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
          )}
        </div>
      ) : (
        <div className="h-24" />
      )}

      {/* Bottom Answer/Reject/End Bar */}
      <div className="w-full max-w-sm pb-4">
        {call.phase === 'ringing' ? (
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={onReject}
              className="h-14 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneOff className="w-5 h-5" />
              Reject
            </button>
            <button
              type="button"
              onClick={onAnswer}
              className="h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Phone className="w-5 h-5" />
              Answer
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onHangup}
            className="w-full h-14 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center justify-center gap-2 transition-colors"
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
      className={`h-[72px] rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-colors disabled:opacity-35 ${
        active
          ? 'bg-[#2563EB] border-[#2563EB] text-white'
          : 'bg-[#0C1424] border-[#1E2E4A] text-[#E2E8F0] hover:bg-[#111D33]'
      }`}
    >
      {icon}
      <span className="text-[11px] font-medium">{label}</span>
    </button>
  );
}
