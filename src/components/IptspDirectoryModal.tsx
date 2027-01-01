import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Globe,
  Phone,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  detectIptspFromNumber,
  getOperatorBadgeGradient,
  getOperatorMonogram,
  getVerificationLabel,
  IPTSP_META,
  IPTSP_OPERATORS,
  searchIptspDirectory,
  TOTAL_UNIQUE_PREFIXES,
} from '../utils/bdIptspMatcher';

interface IptspDirectoryModalProps {
  open: boolean;
  lang: 'en' | 'bn';
  onClose: () => void;
  onDialNumber?: (number: string) => void;
}

export function IptspDirectoryModal({
  open,
  lang,
  onClose,
  onDialNumber,
}: IptspDirectoryModalProps) {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isBn = lang === 'bn';

  const lookupResult = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || !/[0-9]/.test(trimmed)) return null;
    const match = detectIptspFromNumber(trimmed);
    return match.status !== 'none' ? match : null;
  }, [query]);

  const filtered = useMemo(() => searchIptspDirectory(query), [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#060B14]/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pd-iptsp-dir-title"
    >
      <div className="pd-glass-strong pd-animate-in w-full max-w-2xl max-h-[88vh] rounded-3xl overflow-hidden flex flex-col border border-white/25 dark:border-white/10 shadow-2xl">
        {/* Header */}
        <div className="p-5 pb-4 border-b border-[#D8E2EE]/80 dark:border-[#1E2E4A] bg-gradient-to-br from-[#2563EB]/12 via-transparent to-[#0EA5E9]/10 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white flex items-center justify-center shrink-0 shadow-md">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="pd-iptsp-dir-title"
                  className="text-lg font-bold text-[#0B1526] dark:text-white leading-tight truncate"
                >
                  {isBn ? 'বাংলাদেশ IPTSP ডিরেক্টরি' : 'Bangladesh IPTSP Directory'}
                </h2>
                <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                  {IPTSP_OPERATORS.length}{' '}
                  {isBn ? 'টি অপারেটর' : 'Operators'} · {TOTAL_UNIQUE_PREFIXES}{' '}
                  {isBn ? 'টি ইউনিক 096XX প্রিফিক্স' : 'Unique 096XX Prefixes'} ·{' '}
                  {isBn ? 'অফলাইন' : 'Offline'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search / Direct Number Lookup */}
          <div className="mt-3.5 relative">
            <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'কোম্পানির নাম, 096XX প্রিফিক্স বা পূর্ণ নম্বর লিখুন (+88096...)'
                  : 'Search company name, 096XX prefix, or full number (+88096...)'
              }
              className="pd-glass-input w-full h-11 pl-10 pr-9 rounded-2xl text-xs sm:text-sm text-[#0B1526] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8]/70"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#64748B] hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Instant Number Match Banner */}
          {lookupResult && (
            <div
              className={`mt-3 rounded-2xl px-3.5 py-2.5 border text-xs flex items-start gap-2.5 ${
                lookupResult.status === 'matched'
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-950 dark:text-emerald-100'
                  : 'bg-amber-500/12 border-amber-500/35 text-amber-950 dark:text-amber-100'
              }`}
            >
              {lookupResult.status === 'matched' ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="font-bold">
                  {lookupResult.status === 'matched' && lookupResult.operator
                    ? `${lookupResult.operator.companyName} (${lookupResult.matchedPrefix})`
                    : lookupResult.status === 'ambiguous'
                    ? `${isBn ? 'অস্পষ্ট অপারেটর' : 'Ambiguous Operator'} (${lookupResult.matchedPrefix})`
                    : `${isBn ? 'অজানা অপারেটর' : 'Unknown Operator'} (${lookupResult.matchedPrefix})`}
                </div>
                <div className="text-[11px] font-mono opacity-85">
                  {lookupResult.normalizedNumber} · Bangladesh IPTSP
                </div>
                {lookupResult.portabilityWarning && (
                  <div className="text-[11px] leading-snug opacity-90">
                    {lookupResult.portabilityWarning}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Operator List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <div className="text-sm font-semibold text-[#0B1526] dark:text-white">
                {isBn ? 'কোনো অপারেটর পাওয়া যায়নি' : 'No matching operator found'}
              </div>
              <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                {isBn
                  ? 'ভিন্ন কোম্পানির নাম অথবা 096XX প্রিফিক্স দিয়ে চেষ্টা করুন।'
                  : 'Try another company name or 096XX prefix code.'}
              </div>
            </div>
          ) : (
            filtered.map((op) => {
              const expanded = expandedId === op.companyId;
              const ver = getVerificationLabel(op.verificationStatus, lang);
              return (
                <div
                  key={op.companyId}
                  className="rounded-2xl bg-white/70 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : op.companyId)}
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-blue-500/5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getOperatorBadgeGradient(
                          op.companyId
                        )} text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        {getOperatorMonogram(op.companyName)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1526] dark:text-white truncate">
                          {op.companyName}
                        </div>
                        <div className="text-[11px] text-[#52647D] dark:text-[#94A3B8] truncate">
                          {op.brandName} · {op.city} · {op.licenseYear}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {op.prefixCodes.map((prefix) => (
                            <span
                              key={prefix}
                              className="px-2 py-0.5 rounded-md bg-[var(--pd-accent)]/12 text-[var(--pd-accent)] dark:text-blue-300 font-mono text-[10px] font-bold"
                            >
                              {prefix}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <span className="text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      {expanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {expanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#D8E2EE]/70 dark:border-[#1E2E4A] space-y-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${ver.toneClass}`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {ver.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-500/10 text-[#334155] dark:text-[#CBD5E1] text-[10px] font-mono">
                          {op.operatorType} · {op.countryCode}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                            {isBn ? 'মোবাইল কলরেট' : 'Mobile Rate'}
                          </div>
                          <div className="font-semibold text-[#0B1526] dark:text-[#F1F5F9]">
                            {op.mobileRate}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                            {isBn ? 'IP-to-IP কল' : 'IP-to-IP'}
                          </div>
                          <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {op.ipToIp}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                            {isBn ? 'প্ল্যাটফর্ম' : 'Platform'}
                          </div>
                          <div className="font-medium text-[#0B1526] dark:text-[#E2E8F0]">
                            {op.platform}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                            {isBn ? 'SMS সুবিধা' : 'SMS Support'}
                          </div>
                          <div className="font-medium text-[#0B1526] dark:text-[#E2E8F0]">
                            {op.smsSupport}
                          </div>
                        </div>
                      </div>

                      {op.note && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
                          {op.note}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {op.dataSource}
                        </span>
                        {op.helpline && onDialNumber && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onDialNumber(op.helpline);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-[var(--pd-accent)] hover:bg-[var(--pd-accent-hover)] text-white text-[11px] font-semibold whitespace-nowrap"
                          >
                            <Phone className="w-3 h-3" />
                            {op.helpline}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Disclaimer */}
        <div className="px-5 py-3 border-t border-[#D8E2EE]/80 dark:border-[#1E2E4A] bg-[#F4F7FB]/70 dark:bg-[#0B1526]/65 text-[11px] text-[#52647D] dark:text-[#94A3B8] flex items-center gap-2 shrink-0">
          <Globe className="w-3.5 h-3.5 shrink-0 text-[var(--pd-accent)]" />
          <span className="leading-snug">{IPTSP_META.portabilityNote}</span>
        </div>
      </div>
    </div>
  );
}
