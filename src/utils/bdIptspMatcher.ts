import database from '../data/bdIptspDatabase.json';

export type IptspVerificationStatus =
  | 'btrc_cross_checked'
  | 'video_verified'
  | 'video_verified_portability_note';

export interface IptspOperatorRecord {
  companyId: string;
  companyName: string;
  brandName: string;
  prefixCodes: string[];
  operatorType: string;
  countryCode: string;
  city: string;
  licenseYear: number;
  mobileRate: string;
  ipToIp: string;
  platform: string;
  smsSupport: string;
  helpline: string;
  verificationStatus: IptspVerificationStatus;
  dataSource: string;
  note?: string;
}

export type IptspMatchStatus = 'matched' | 'ambiguous' | 'unknown_iptsp' | 'none';

export interface IptspMatchResult {
  status: IptspMatchStatus;
  normalizedNumber: string;
  matchedPrefix: string | null;
  operator: IptspOperatorRecord | null;
  candidates: IptspOperatorRecord[];
  displayName: string;
  operatorType: string;
  country: string;
  portabilityWarning: string | null;
}

export const IPTSP_META = database.metadata;
export const IPTSP_OPERATORS: IptspOperatorRecord[] = database.operators.map((op) => ({
  ...op,
  prefixCodes: Array.from(new Set(op.prefixCodes.map((p) => p.trim()).filter(Boolean))),
  verificationStatus: op.verificationStatus as IptspVerificationStatus,
}));

// Pre-build O(1) prefix lookup map + sorted unique prefix lengths (longest first)
const PREFIX_MAP = new Map<string, IptspOperatorRecord[]>();
const PREFIX_LENGTH_SET = new Set<number>();

for (const op of IPTSP_OPERATORS) {
  for (const prefix of op.prefixCodes) {
    const existing = PREFIX_MAP.get(prefix);
    if (existing) {
      if (!existing.some((item) => item.companyId === op.companyId)) {
        existing.push(op);
      }
    } else {
      PREFIX_MAP.set(prefix, [op]);
    }
    PREFIX_LENGTH_SET.add(prefix.length);
  }
}

const SORTED_PREFIX_LENGTHS = Array.from(PREFIX_LENGTH_SET).sort((a, b) => b - a);

export const TOTAL_UNIQUE_PREFIXES = PREFIX_MAP.size;

const BADGE_PALETTE = [
  'from-blue-600 to-cyan-500',
  'from-indigo-600 to-blue-500',
  'from-sky-600 to-teal-500',
  'from-emerald-600 to-teal-500',
  'from-violet-600 to-indigo-500',
  'from-cyan-600 to-blue-500',
  'from-rose-600 to-pink-500',
  'from-amber-600 to-orange-500',
];

export function getOperatorBadgeGradient(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum += seed.charCodeAt(i);
  }
  return BADGE_PALETTE[sum % BADGE_PALETTE.length];
}

export function getOperatorMonogram(name: string): string {
  const words = name
    .replace(/[().,/]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['ltd', 'limited', 'pvt', 'bd', 'the', 'and'].includes(w.toLowerCase()));
  if (words.length === 0) return 'IP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/**
 * Normalizes any Bangladesh phone number input (+88096..., 0088096..., 88096...,
 * +88 096..., 88 096..., 096..., or bare 96...) to local format starting with `0`.
 * Returns null if the number explicitly belongs to a non-Bangladesh country code.
 */
export function normalizeBdIptspNumber(raw: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return null;

  // Handle explicit international prefix
  if (cleaned.startsWith('+')) {
    if (cleaned.startsWith('+880')) {
      return '0' + cleaned.slice(4).replace(/[^0-9]/g, '');
    }
    if (cleaned.startsWith('+88')) {
      const rest = cleaned.slice(3).replace(/[^0-9]/g, '');
      return rest.startsWith('0') ? rest : '0' + rest;
    }
    return null;
  }

  const digits = cleaned.replace(/[^0-9]/g, '');
  if (!digits) return null;

  if (digits.startsWith('00880')) return '0' + digits.slice(5);
  if (digits.startsWith('0088')) {
    const rest = digits.slice(4);
    return rest.startsWith('0') ? rest : '0' + rest;
  }
  if (digits.startsWith('880') && digits.length >= 5) return '0' + digits.slice(3);
  if (digits.startsWith('88096')) return '0' + digits.slice(3);
  if (digits.startsWith('88') && digits.length >= 5 && digits.slice(2, 5) === '096') {
    return digits.slice(2);
  }
  if (digits.startsWith('96') && digits.length >= 4 && digits.length <= 10) {
    return '0' + digits;
  }
  return digits;
}

/**
 * Matches a phone number against the local Bangladesh IPTSP database using
 * longest-matching prefix logic. Explicitly handles ambiguous & unknown codes.
 */
export function detectIptspFromNumber(raw: string): IptspMatchResult {
  const normalized = normalizeBdIptspNumber(raw);
  if (!normalized || !normalized.startsWith('096')) {
    return {
      status: 'none',
      normalizedNumber: normalized ?? '',
      matchedPrefix: null,
      operator: null,
      candidates: [],
      displayName: '',
      operatorType: '',
      country: 'Bangladesh',
      portabilityWarning: null,
    };
  }

  // Try longest prefix first
  for (const len of SORTED_PREFIX_LENGTHS) {
    if (normalized.length < len) continue;
    const candidatePrefix = normalized.slice(0, len);
    const matches = PREFIX_MAP.get(candidatePrefix);
    if (matches && matches.length > 0) {
      if (matches.length > 1) {
        return {
          status: 'ambiguous',
          normalizedNumber: normalized,
          matchedPrefix: candidatePrefix,
          operator: null,
          candidates: matches,
          displayName: 'Ambiguous Operator',
          operatorType: 'Bangladesh IPTSP',
          country: 'Bangladesh',
          portabilityWarning:
            'Multiple operators share this prefix. Current operator cannot be confirmed from prefix alone.',
        };
      }
      const op = matches[0];
      return {
        status: 'matched',
        normalizedNumber: normalized,
        matchedPrefix: candidatePrefix,
        operator: op,
        candidates: [op],
        displayName: op.companyName,
        operatorType: op.operatorType,
        country: 'Bangladesh',
        portabilityWarning:
          op.verificationStatus === 'video_verified_portability_note'
            ? op.note ??
              'Prefix assignments may change due to license updates or reassignment. Verify via BTRC if critical.'
            : null,
      };
    }
  }

  // Prefix starts with 096 but does not match any verified code yet
  if (normalized.length >= 5) {
    return {
      status: 'unknown_iptsp',
      normalizedNumber: normalized,
      matchedPrefix: normalized.slice(0, 5),
      operator: null,
      candidates: [],
      displayName: 'Unknown Operator',
      operatorType: 'Bangladesh IPTSP',
      country: 'Bangladesh',
      portabilityWarning:
        'Prefix is not in the current local database (possible new allocation or reassignment).',
    };
  }

  return {
    status: 'none',
    normalizedNumber: normalized,
    matchedPrefix: null,
    operator: null,
    candidates: [],
    displayName: '',
    operatorType: 'Bangladesh IPTSP',
    country: 'Bangladesh',
    portabilityWarning: null,
  };
}

/**
 * Searches the Bangladesh IPTSP directory by company name, brand, city,
 * prefix code, or full phone number (with automatic +880/880/0 normalization).
 */
export function searchIptspDirectory(query: string): IptspOperatorRecord[] {
  const q = query.trim();
  if (!q) return IPTSP_OPERATORS;

  const lower = q.toLowerCase();
  const normalized = normalizeBdIptspNumber(q);

  // If the query looks like a full 096 number, prioritize exact longest-prefix match
  if (normalized && normalized.startsWith('096') && normalized.length >= 5) {
    const match = detectIptspFromNumber(q);
    if (match.status === 'matched' && match.operator) return [match.operator];
    if (match.status === 'ambiguous' && match.candidates.length > 0) return match.candidates;
  }

  return IPTSP_OPERATORS.filter((op) => {
    if (
      op.companyName.toLowerCase().includes(lower) ||
      op.brandName.toLowerCase().includes(lower) ||
      op.city.toLowerCase().includes(lower) ||
      op.platform.toLowerCase().includes(lower) ||
      op.companyId.toLowerCase().includes(lower)
    ) {
      return true;
    }
    const cleanDigits = normalized ?? q.replace(/[^0-9]/g, '');
    if (cleanDigits) {
      return op.prefixCodes.some(
        (prefix) => prefix.includes(cleanDigits) || cleanDigits.startsWith(prefix)
      );
    }
    return false;
  });
}

export function getVerificationLabel(
  status: IptspVerificationStatus,
  lang: 'en' | 'bn'
): { label: string; toneClass: string } {
  if (status === 'btrc_cross_checked') {
    return {
      label: lang === 'bn' ? 'যাচাইকৃত (ভিডিও + রেফারেন্স)' : 'Verified (Source + Cross-check)',
      toneClass:
        'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    };
  }
  if (status === 'video_verified_portability_note') {
    return {
      label:
        lang === 'bn'
          ? 'ভিডিও তালিকা (BTRC যাচাই পরামর্শ)'
          : 'Directory Match (Verify Portability)',
      toneClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
    };
  }
  return {
    label: lang === 'bn' ? 'ভিডিও তালিকা যাচাইকৃত' : 'Verified from Directory',
    toneClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30',
  };
}
