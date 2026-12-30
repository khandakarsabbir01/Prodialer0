import { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (variant === 'card') {
    return (
      <>
        <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[var(--pd-accent)] text-white flex items-center justify-center shrink-0">
              {isInstalled ? <CheckCircle2 className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#0B1526] dark:text-white">
                {isInstalled ? 'Installed as Phone App' : 'Install ProDialer on Phone'}
              </div>
              <div className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                {isInstalled
                  ? 'Running in standalone mode. Supports tel: call links and offline caching.'
                  : 'Add to your home screen for full-screen standalone dialing, offline cache, and tel: link handling.'}
              </div>
            </div>
          </div>

          {!isInstalled && (
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  install();
                } else {
                  setShowGuide(true);
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Install App' : isIOS ? 'Add to Home' : 'How to Install'}
            </button>
          )}
        </div>

        {showGuide && (
          <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  if (isInstalled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            install();
          } else {
            setShowGuide(true);
          }
        }}
        className="w-full h-10 px-3 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>

      {showGuide && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
}

function InstallGuideModal({
  isIOS,
  onClose,
}: {
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B1526] dark:text-white">
            {isIOS ? 'Install on iPhone / iPad' : 'Install on Android / Desktop'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="text-xs text-[#52647D] dark:text-[#CBD5E1] space-y-2.5 leading-relaxed list-decimal list-inside">
            <li>
              Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3 h-3" /> Share</strong> button in Safari.
            </li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> to launch ProDialer like a native phone app.</li>
          </ol>
        ) : (
          <ol className="text-xs text-[#52647D] dark:text-[#CBD5E1] space-y-2.5 leading-relaxed list-decimal list-inside">
            <li>Open <strong>https://prodialer.ai.studio</strong> in Chrome or Edge.</li>
            <li>Tap the browser menu (<strong>⋮</strong>) and select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>To replace your phone&apos;s native dialer app completely, build the Android APK from <strong>Android Code</strong> and set ProDialer as the <strong>Default Phone App</strong>.</li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-xs font-semibold"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — cached data active</span>
    </div>
  );
}
