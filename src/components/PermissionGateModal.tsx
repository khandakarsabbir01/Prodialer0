import {
  BatteryCharging,
  Check,
  CheckCircle2,
  Layers,
  Mic,
  Bell,
  MessageSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
  History,
  X,
  Zap,
} from 'lucide-react';
import type { NativeDeviceInfo, NativePermissionStatus } from '../utils/nativeBridge';

interface PermissionGateModalProps {
  open: boolean;
  blocking: boolean;
  isNativeApp: boolean;
  lang: 'en' | 'bn';
  deviceInfo: NativeDeviceInfo | null;
  permissions: NativePermissionStatus | null;
  autostartConfirmed: boolean;
  onRequestRuntimePermissions: () => void;
  onRequestBattery: () => void;
  onOpenAutostart: () => void;
  onConfirmAutostart: () => void;
  onOpenOverlayPopups: () => void;
  onRefreshStatus: () => void;
  onOpenAppSettings: () => void;
  onClose: () => void;
}

export function PermissionGateModal({
  open,
  blocking,
  isNativeApp,
  lang,
  deviceInfo,
  permissions,
  autostartConfirmed,
  onRequestRuntimePermissions,
  onRequestBattery,
  onOpenAutostart,
  onConfirmAutostart,
  onOpenOverlayPopups,
  onRefreshStatus,
  onOpenAppSettings,
  onClose,
}: PermissionGateModalProps) {
  if (!open) return null;

  const deviceTitle = deviceInfo
    ? `${deviceInfo.manufacturer} ${deviceInfo.model}`.trim()
    : 'Android Device';
  const osLabel = deviceInfo?.osLabel ?? 'MIUI / HyperOS';

  const runtimeChecks = [
    { key: 'contacts', label: 'Contacts', icon: <Users className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.contacts) },
    { key: 'callLog', label: 'Call Log', icon: <History className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.callLog) },
    { key: 'phone', label: 'Phone / Dual-SIM', icon: <Phone className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.phone) },
    { key: 'sms', label: 'SMS', icon: <MessageSquare className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.sms) },
    { key: 'microphone', label: 'Microphone', icon: <Mic className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.microphone) },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, ok: !isNativeApp || Boolean(permissions?.notifications) },
  ];

  const allRuntimeOk = runtimeChecks.every((c) => c.ok);
  const batteryOk = !isNativeApp || Boolean(permissions?.batteryUnrestricted);
  const overlayOk = !isNativeApp || Boolean(permissions?.overlayPopups);
  const autostartOk = !isNativeApp || autostartConfirmed;

  const step1Done = allRuntimeOk;
  const step2Done = batteryOk && autostartOk;
  const step3Done = overlayOk;
  const allReady = step1Done && step2Done && step3Done;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Background and battery setup"
    >
      <div className="w-full max-w-[410px] rounded-[28px] bg-white dark:bg-[#0C1424] border border-[#E2E8F0] dark:border-[#1E2E4A] shadow-2xl p-5 sm:p-6 space-y-5 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                allReady
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[var(--pd-accent)]/15 text-[var(--pd-accent)]'
              }`}
            >
              {allReady ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <ShieldCheck className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9] leading-tight">
                {lang === 'bn' ? 'পারমিশন ও ব্যাটারি সেটআপ' : 'Background & battery setup'}
              </h2>
              <div className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#111D33] text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1] max-w-full">
                <Smartphone className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {deviceTitle} · {osLabel}
                </span>
              </div>
            </div>
          </div>

          {!blocking && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#111D33] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 3-Step Progress Line (Matches Screenshot) */}
        <div className="flex items-center gap-2 px-1">
          <StepDot done={step1Done} label="1" />
          <div className={`h-1 flex-1 rounded-full ${step1Done ? 'bg-emerald-500' : 'bg-[#E2E8F0] dark:bg-[#1E2E4A]'}`} />
          <StepDot done={step2Done} label="2" />
          <div className={`h-1 flex-1 rounded-full ${step2Done ? 'bg-emerald-500' : 'bg-[#E2E8F0] dark:bg-[#1E2E4A]'}`} />
          <StepDot done={step3Done} label="3" />
        </div>

        {allReady ? (
          /* Ready State matching screenshot */
          <div className="text-center space-y-3 py-1">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 mx-auto flex items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {deviceTitle} is ready!
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                {osLabel} is configured for reliable contacts, call history, SIM calling, and incoming calls.
              </p>
            </div>
          </div>
        ) : (
          /* Mandatory Permissions Warning */
          <div className="text-center space-y-1">
            <p className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
              {lang === 'bn'
                ? 'এই সবগুলো পারমিশন চালু না করা পর্যন্ত অ্যাপ চালু হবে না।'
                : 'Enable every required permission below before using ProDialer.'}
            </p>
          </div>
        )}

        {/* Background & Battery 3-Item Card (Matches Screenshot) */}
        <div className="rounded-2xl bg-[#F8FAFC] dark:bg-[#111D33] border border-[#E2E8F0] dark:border-[#1E2E4A] divide-y divide-[#E2E8F0] dark:divide-[#1E2E4A]">
          <SetupRow
            icon={<BatteryCharging className="w-4 h-4" />}
            title="Set Battery Saver to 'No restrictions'"
            done={batteryOk}
            actionLabel="Allow"
            onAction={onRequestBattery}
          />
          <SetupRow
            icon={<Zap className="w-4 h-4" />}
            title="Enable Background Autostart"
            done={autostartOk}
            actionLabel="Open"
            onAction={onOpenAutostart}
            secondaryActionLabel={!autostartOk ? 'Mark Done' : undefined}
            onSecondaryAction={!autostartOk ? onConfirmAutostart : undefined}
          />
          <SetupRow
            icon={<Layers className="w-4 h-4" />}
            title="Allow Lock Screen & Background Pop-ups"
            done={overlayOk}
            actionLabel="Allow"
            onAction={onOpenOverlayPopups}
          />
        </div>

        {/* Core Runtime Permissions Grid */}
        {!allReady && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                Phone & Data Permissions
              </span>
              <button
                type="button"
                onClick={onRequestRuntimePermissions}
                className="font-bold text-[var(--pd-accent)] hover:underline"
              >
                Grant All
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {runtimeChecks.map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium ${
                    item.ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.ok ? <Check className="w-3.5 h-3.5 shrink-0" /> : <span>!</span>}
                </div>
              ))}
            </div>
            {isNativeApp && !permissions?.sms && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                {lang === 'bn'
                  ? 'Messages/SMS ব্লক দেখালে নিচের "অ্যাপ সেটিংস"-এ গিয়ে উপরের ⋮ (তিন ডট) → "Allow restricted settings" চালু করুন, তারপর Permissions → Messages Allow দিন।'
                  : 'If Messages/SMS says restricted: tap "App Settings" → ⋮ (top-right) → "Allow restricted settings", then allow Messages.'}
              </div>
            )}
          </div>
        )}

        {/* Primary Bottom CTA */}
        {allReady ? (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-12 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            Done · Start Calling
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onRequestRuntimePermissions}
              className="w-full h-12 rounded-2xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-sm font-bold transition-colors"
            >
              {lang === 'bn' ? 'সব পারমিশন দিন' : 'Grant Required Permissions'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRefreshStatus}
                className="h-10 rounded-xl border border-[#CBD5E1] dark:border-[#334155] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {lang === 'bn' ? 'আবার চেক করুন' : 'Re-check Status'}
              </button>
              <button
                type="button"
                onClick={onOpenAppSettings}
                className="h-10 rounded-xl border border-[#CBD5E1] dark:border-[#334155] text-xs font-semibold text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {lang === 'bn' ? 'অ্যাপ সেটিংস' : 'App Settings'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StepDot({ done, label }: { done: boolean; label: string }) {
  return (
    <div
      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
        done
          ? 'bg-emerald-500 text-white'
          : 'bg-[#E2E8F0] dark:bg-[#1E2E4A] text-[#64748B] dark:text-[#94A3B8]'
      }`}
    >
      {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : label}
    </div>
  );
}

function SetupRow({
  icon,
  title,
  done,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}: {
  icon: React.ReactNode;
  title: string;
  done: boolean;
  actionLabel: string;
  onAction: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}) {
  return (
    <div className="px-3.5 py-3 flex items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
            done
              ? 'bg-emerald-500 text-white'
              : 'bg-[#E2E8F0] dark:bg-[#1E2E4A] text-[#475569] dark:text-[#94A3B8]'
          }`}
        >
          {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : icon}
        </span>
        <span className="text-[13px] font-medium text-[#0B1526] dark:text-[#F1F5F9] leading-snug">
          {title}
        </span>
      </div>

      {done ? (
        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
          Done
        </span>
      ) : (
        <div className="flex items-center gap-1.5 shrink-0">
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="px-2 h-7 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
            >
              {secondaryActionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onAction}
            className="px-2.5 h-7 rounded-lg bg-[var(--pd-accent)] text-white text-[11px] font-semibold"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
