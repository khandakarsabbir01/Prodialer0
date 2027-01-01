import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import {
  hasEnrolledBiometric,
  isBiometricAvailable,
  verifyBiometricUnlock,
} from '../utils/security';

interface AppLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
}

export function AppLockScreen({ expectedPin, onUnlock }: AppLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [bioReady, setBioReady] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const enrolled = hasEnrolledBiometric();
      if (!enrolled) return;
      const avail = await isBiometricAvailable();
      if (active && avail) setBioReady(true);
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const pressDigit = (d: string) => {
    setError(false);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      if (next === expectedPin) {
        setPin('');
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => setPin(''), 350);
      }
    }
  };

  const handleBiometric = async () => {
    const ok = await verifyBiometricUnlock();
    if (ok) {
      onUnlock();
    } else {
      setError(true);
      window.setTimeout(() => setError(false), 1200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] overflow-hidden bg-[#0B1220] text-white flex flex-col items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label="App lock screen"
    >
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl opacity-45"
        style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.6) 0%, transparent 72%)' }}
        aria-hidden="true"
      />
      <div className="pd-glass-btn-primary relative z-10 w-15 h-15 rounded-2xl flex items-center justify-center mb-5">
        <Lock className="w-6 h-6" />
      </div>
      <h2 className="relative z-10 text-xl font-bold tracking-tight">ProDialer Locked</h2>
      <p className="relative z-10 text-xs text-[#AAB7CC] mt-1">
        {error ? 'Authentication failed. Please try again.' : 'Enter your 4-digit security PIN'}
      </p>

      <div className="relative z-10 flex items-center gap-3 my-7">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`w-3.5 h-3.5 rounded-full border transition-colors ${
              pin.length > idx
                ? error
                  ? 'bg-rose-500 border-rose-500'
                  : 'bg-[#3B82F6] border-[#60A5FA]'
                : 'border-white/30'
            }`}
          />
        ))}
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-3 w-full max-w-[260px]">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => pressDigit(d)}
            className="h-14 rounded-2xl bg-white/8 hover:bg-white/14 active:scale-95 border border-white/14 backdrop-blur-md text-lg font-mono font-semibold transition-transform duration-150 cursor-pointer"
          >
            {d}
          </button>
        ))}
        {bioReady ? (
          <button
            type="button"
            onClick={() => void handleBiometric()}
            aria-label="Unlock with fingerprint"
            className="h-14 rounded-2xl bg-blue-500/20 hover:bg-blue-500/30 active:scale-95 border border-blue-400/35 backdrop-blur-md flex items-center justify-center text-blue-300 transition-transform duration-150 cursor-pointer"
          >
            <Fingerprint className="w-6 h-6" />
          </button>
        ) : (
          <div />
        )}
        <button
          type="button"
          onClick={() => pressDigit('0')}
          className="h-14 rounded-2xl bg-white/8 hover:bg-white/14 active:scale-95 border border-white/14 backdrop-blur-md text-lg font-mono font-semibold transition-transform duration-150 cursor-pointer"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          aria-label="Delete digit"
          className="h-14 rounded-2xl bg-white/8 hover:bg-white/14 active:scale-95 border border-white/14 backdrop-blur-md flex items-center justify-center text-[#AAB7CC] transition-transform duration-150 cursor-pointer"
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
