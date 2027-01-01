import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatBytes, type AppUpdateState } from '../hooks/useAppUpdate';

interface AppUpdateDialogProps {
  lang: 'en' | 'bn';
  state: AppUpdateState;
}

export function AppUpdateDialog({ lang, state }: AppUpdateDialogProps) {
  if (!state.dialogOpen) return null;

  const isBn = lang === 'bn';
  const currentLabel = `v${state.currentVersionName || '1.0.0'}`;
  const latestLabel = state.latestVersionName
    ? `v${state.latestVersionName}`
    : state.latestTag || (isBn ? 'নতুন ভার্সন' : 'New Version');
  const effectiveTotal = state.totalBytes > 0 ? state.totalBytes : state.apkSize;
  const clampedPercent = Math.min(100, Math.max(0, Math.round(state.percent)));
  const isBusy = state.downloadState === 'downloading' || state.downloadState === 'verifying';
  const canDismissSkip =
    state.downloadState === 'idle' ||
    state.downloadState === 'cancelled' ||
    state.downloadState === 'error';

  const handleClose = (skipVersion: boolean) => {
    // Allow hiding the dialog during active download without cancelling it
    state.dismissDialog(skipVersion && canDismissSkip);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#060B14]/60 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pd-update-dialog-title"
    >
      <div className="pd-glass-strong pd-animate-in w-full max-w-md rounded-3xl overflow-hidden border border-white/25 dark:border-white/10 shadow-2xl">
        {/* Top Accent Header */}
        <div className="relative p-5 pb-4 border-b border-[#D8E2EE]/80 dark:border-[#1E2E4A]/90 bg-gradient-to-br from-[#2563EB]/12 via-transparent to-[#0EA5E9]/10">
          <button
            type="button"
            onClick={() => handleClose(false)}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="absolute top-4 right-4 w-8 h-8 rounded-xl flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <div className="relative shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="ProDialer"
                className="w-14 h-14 rounded-2xl object-cover border border-white/50 dark:border-white/15 shadow-lg"
              />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[var(--pd-accent)] text-white flex items-center justify-center shadow ring-2 ring-white dark:ring-[#0F1B30]">
                <Download className="w-3 h-3" />
              </span>
            </div>

            <div className="min-w-0">
              <h2
                id="pd-update-dialog-title"
                className="text-lg font-bold tracking-tight text-[#0B1526] dark:text-white leading-tight"
              >
                {isBn ? 'নতুন আপডেট পাওয়া গেছে' : 'Update Available'}
              </h2>
              <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 truncate">
                ProDialer · GitHub Releases
              </p>
            </div>
          </div>

          {/* Version & Size Metrics */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/65 dark:bg-[#0B1526]/55 border border-[#D8E2EE]/80 dark:border-[#1E2E4A] px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wide text-[#52647D] dark:text-[#94A3B8]">
                {isBn ? 'বর্তমান' : 'Current'}
              </div>
              <div className="text-xs font-mono font-bold text-[#0B1526] dark:text-[#E2E8F0] mt-0.5 truncate">
                {currentLabel}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--pd-accent)]/12 dark:bg-[var(--pd-accent)]/20 border border-[var(--pd-accent)]/30 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--pd-accent)] dark:text-blue-300">
                {isBn ? 'সর্বশেষ' : 'Latest'}
              </div>
              <div className="text-xs font-mono font-bold text-[var(--pd-accent)] dark:text-blue-200 mt-0.5 truncate">
                {latestLabel}
              </div>
            </div>

            <div className="rounded-2xl bg-white/65 dark:bg-[#0B1526]/55 border border-[#D8E2EE]/80 dark:border-[#1E2E4A] px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wide text-[#52647D] dark:text-[#94A3B8]">
                {isBn ? 'সাইজ' : 'Size'}
              </div>
              <div className="text-xs font-mono font-bold text-[#0B1526] dark:text-[#E2E8F0] mt-0.5 truncate">
                {effectiveTotal > 0 ? formatBytes(effectiveTotal) : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Release Notes (plain text only — never raw HTML) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                {isBn ? 'কী নতুন আছে (Release Notes)' : "What's New"}
              </span>
              {state.sha256 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  SHA-256
                </span>
              )}
            </div>
            <div className="max-h-36 overflow-y-auto rounded-2xl bg-[#F4F7FB]/85 dark:bg-[#0B1526]/65 border border-[#D8E2EE]/80 dark:border-[#1E2E4A] p-3 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1] whitespace-pre-wrap break-words">
              {state.releaseNotes?.trim()
                ? state.releaseNotes.trim()
                : isBn
                ? 'বাগ ফিক্স, নিরাপত্তা উন্নতি এবং SIP ও ডায়ালার পারফরম্যান্স আপগ্রেড।'
                : 'Bug fixes, security hardening, and SIP & dialer stability improvements.'}
            </div>
          </div>

          {/* Download / Verify Progress States */}
          {(state.downloadState === 'downloading' || state.downloadState === 'paused') && (
            <div className="rounded-2xl bg-white/65 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                  {state.downloadState === 'paused'
                    ? isBn
                      ? 'ডাউনলোড বিরতিতে আছে'
                      : 'Download paused'
                    : isBn
                    ? 'APK ডাউনলোড হচ্ছে...'
                    : 'Downloading APK...'}
                </span>
                <span className="font-mono font-bold text-[var(--pd-accent)] dark:text-blue-300 tabular-nums">
                  {clampedPercent}%
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#E2E8F0] dark:bg-[#1E2E4A] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    state.downloadState === 'paused'
                      ? 'bg-amber-500'
                      : 'bg-gradient-to-r from-[#2563EB] to-[#0EA5E9]'
                  }`}
                  style={{ width: `${clampedPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#52647D] dark:text-[#94A3B8] tabular-nums">
                <span>
                  {formatBytes(state.downloadedBytes)} / {formatBytes(effectiveTotal)}
                </span>
                <span>
                  {state.downloadState === 'downloading' && state.speedBps > 0
                    ? `${formatBytes(state.speedBps)}/s`
                    : state.downloadState === 'paused'
                    ? isBn
                      ? 'রিজিউম করতে চাপুন'
                      : 'Ready to resume'
                    : '—'}
                </span>
              </div>
            </div>
          )}

          {state.downloadState === 'verifying' && (
            <div className="rounded-2xl bg-[var(--pd-accent)]/10 border border-[var(--pd-accent)]/30 p-3.5 flex items-center gap-3 text-xs text-[#0B1526] dark:text-[#E2E8F0]">
              <Loader2 className="w-4 h-4 text-[var(--pd-accent)] animate-spin shrink-0" />
              <span>
                {isBn
                  ? 'SHA-256 চেকসাম, প্যাকেজ আইডি এবং সাইনিং সার্টিফিকেট যাচাই করা হচ্ছে...'
                  : 'Verifying SHA-256 checksum, package ID, and signing certificate...'}
              </span>
            </div>
          )}

          {state.downloadState === 'ready' && (
            <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/35 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {isBn ? 'আপডেট যাচাই সম্পন্ন ও ইনস্টলের জন্য প্রস্তুত' : 'Verified & ready to install'}
                </div>
                <div className="opacity-85">
                  {isBn
                    ? 'আপনার সব কনট্যাক্ট, কল হিস্ট্রি ও SIP সেটিংস নিরাপদ থাকবে। ইনস্টলের আগে Android আপনার অনুমতি চাইবে।'
                    : 'Your contacts, call history, and SIP settings stay intact. Android will ask you to confirm installation.'}
                </div>
              </div>
            </div>
          )}

          {state.needsInstallPermission && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/40 p-3.5 flex items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {isBn
                    ? 'আপডেট ইনস্টল করতে "Install unknown apps" অনুমতি চালু করুন।'
                    : 'Allow "Install unknown apps" permission for ProDialer to open the installer.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void state.openInstallPermission()}
                className="px-3 h-8 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap"
              >
                {isBn ? 'অনুমতি দিন' : 'Allow'}
              </button>
            </div>
          )}

          {state.downloadState === 'error' && state.downloadError && (
            <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span className="break-words">{state.downloadError}</span>
            </div>
          )}

          {!state.isNative && (
            <div className="rounded-2xl bg-[#F4F7FB] dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] px-3 py-2 text-[11px] text-[#52647D] dark:text-[#94A3B8]">
              {isBn
                ? 'ওয়েব প্রিভিউতে আছেন — Android APK-এর ভেতরে আপডেট সরাসরি ডাউনলোড ও ইনস্টল হবে।'
                : 'Previewing in web browser — on the Android APK, downloads run in-app with integrity checks.'}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
            {state.downloadState === 'downloading' && (
              <>
                <button
                  type="button"
                  onClick={() => void state.cancelDownload()}
                  className="px-4 h-11 rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void state.pauseDownload()}
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors"
                >
                  <Pause className="w-4 h-4" />
                  {isBn ? 'বিরতি' : 'Pause'}
                </button>
              </>
            )}

            {state.downloadState === 'paused' && (
              <>
                <button
                  type="button"
                  onClick={() => void state.cancelDownload()}
                  className="px-4 h-11 rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void state.startDownload(true)}
                  className="pd-glass-btn-primary inline-flex items-center justify-center gap-2 px-5 h-11 rounded-2xl text-white text-xs font-bold"
                >
                  <Play className="w-4 h-4" />
                  {isBn ? 'আবার চালু করুন' : 'Resume'}
                </button>
              </>
            )}

            {state.downloadState === 'ready' && (
              <>
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="px-4 h-11 rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] text-xs font-semibold transition-colors"
                >
                  {isBn ? 'পরে' : 'Later'}
                </button>
                <button
                  type="button"
                  onClick={() => void state.installUpdate()}
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-lg shadow-emerald-600/20"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isBn ? 'ইনস্টল করুন' : 'Install Update'}
                </button>
              </>
            )}

            {(state.downloadState === 'idle' ||
              state.downloadState === 'cancelled' ||
              state.downloadState === 'error') && (
              <>
                <button
                  type="button"
                  onClick={() => handleClose(true)}
                  className="px-4 h-11 rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33] text-xs font-semibold transition-colors"
                >
                  {isBn ? 'পরে আপডেট করব' : 'Later'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (state.isNative) {
                      void state.startDownload(false);
                    } else if (state.apkUrl) {
                      void state.startDownload(false);
                    } else {
                      state.applyUpdate();
                    }
                  }}
                  className="pd-glass-btn-primary inline-flex items-center justify-center gap-2 px-5 h-11 rounded-2xl text-white text-xs font-bold"
                >
                  {state.downloadState === 'error' ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : state.isNative ? (
                    <Download className="w-4 h-4" />
                  ) : state.apkUrl ? (
                    <ExternalLink className="w-4 h-4" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  {state.downloadState === 'error'
                    ? isBn
                      ? 'আবার চেষ্টা করুন'
                      : 'Retry'
                    : isBn
                    ? 'এখনই আপডেট করুন'
                    : 'Update Now'}
                </button>
              </>
            )}

            {isBusy && state.downloadState === 'verifying' && (
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="px-4 h-11 rounded-2xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] text-xs font-semibold"
              >
                {isBn ? 'ব্যাকগ্রাউন্ডে রাখুন' : 'Hide'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
