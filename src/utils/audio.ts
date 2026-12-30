import type { RingtoneId } from '../types/prodialer';

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
};

let audioCtx: AudioContext | null = null;
let ringInterval: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playDtmfTone(digit: string, durationMs = 110): void {
  const freqs = DTMF_FREQS[digit];
  if (!freqs) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
    gain.connect(ctx.destination);

    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    });
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export function playRingtoneBurst(ringtone: RingtoneId): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const patterns: Record<RingtoneId, { freqs: number[]; step: number; dur: number; wave: OscillatorType }> = {
    system: { freqs: [523.25, 659.25, 783.99, 1046.5], step: 0.14, dur: 0.28, wave: 'sine' },
    classic: { freqs: [440, 480], step: 0, dur: 0.45, wave: 'sine' },
    modern: { freqs: [523.25, 659.25, 783.99], step: 0.12, dur: 0.28, wave: 'triangle' },
    pulse: { freqs: [587.33, 440], step: 0.18, dur: 0.22, wave: 'sine' },
    digital: { freqs: [880, 660, 880], step: 0.1, dur: 0.14, wave: 'square' },
  };

  const p = patterns[ringtone] || patterns.modern;
  const now = ctx.currentTime;

  try {
    if (ringtone === 'classic') {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
      gain.connect(ctx.destination);
      p.freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = p.wave;
        osc.frequency.setValueAtTime(f, now);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + p.dur + 0.02);
      });
    } else {
      p.freqs.forEach((f, idx) => {
        const start = now + idx * p.step;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(ringtone === 'digital' ? 0.025 : 0.06, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + p.dur);
        gain.connect(ctx.destination);
        const osc = ctx.createOscillator();
        osc.type = p.wave;
        osc.frequency.setValueAtTime(f, start);
        osc.connect(gain);
        osc.start(start);
        osc.stop(start + p.dur + 0.02);
      });
    }
  } catch {
    // Ignore audio context errors
  }
}

export function startIncomingRingtone(ringtone: RingtoneId): void {
  stopIncomingRingtone();
  playRingtoneBurst(ringtone);
  ringInterval = window.setInterval(() => {
    playRingtoneBurst(ringtone);
  }, 1900);
}

export function stopIncomingRingtone(): void {
  if (ringInterval !== null) {
    window.clearInterval(ringInterval);
    ringInterval = null;
  }
}
