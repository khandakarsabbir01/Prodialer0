import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';

interface AppLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
}

export function AppLockScreen({ expectedPin, onUnlock }: AppLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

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

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#060B14] text-white flex flex-col items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label="App lock screen"
    >
      <div className="w-14 h-14 rounded-2xl bg-[var(--pd-accent)] flex items-center justify-center mb-5">
        <Lock className="w-6 h-6" />
      </div>
      <h2 className="text-xl font-bold tracking-tight">ProDialer Locked</h2>
      <p className="text-xs text-[#94A3B8] mt-1">
        {error ? 'Incorrect PIN. Please try again.' : 'Enter your 4-digit security PIN'}
      </p>

      <div className="flex items-center gap-3 my-7">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`w-3.5 h-3.5 rounded-full border transition-colors ${
              pin.length > idx
                ? error
                  ? 'bg-rose-500 border-rose-500'
                  : 'bg-[var(--pd-accent)] border-[var(--pd-accent)]'
                : 'border-[#475569]'
            }`}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => pressDigit(d)}
            className="h-14 rounded-2xl bg-[#0C1424] hover:bg-[#111D33] border border-[#1E2E4A] text-lg font-mono font-semibold"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => pressDigit('0')}
          className="h-14 rounded-2xl bg-[#0C1424] hover:bg-[#111D33] border border-[#1E2E4A] text-lg font-mono font-semibold"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          aria-label="Delete digit"
          className="h-14 rounded-2xl bg-[#0C1424] hover:bg-[#111D33] border border-[#1E2E4A] flex items-center justify-center text-[#94A3B8]"
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
