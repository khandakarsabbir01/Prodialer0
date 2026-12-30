export function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateGroup(iso: string, lang: 'en' | 'bn' = 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000);

  if (diffDays === 0) return lang === 'bn' ? 'আজ' : 'Today';
  if (diffDays === 1) return lang === 'bn' ? 'গতকাল' : 'Yesterday';
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '#';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function normalizePhone(value: string): string {
  return value.replace(/[^0-9+*#]/g, '');
}

export function createSessionId(accountId: string): string {
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const tag = accountId.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase();
  return `SES-${tag}-${suffix}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const T9_MAP: Record<string, string> = {
  a: '2', b: '2', c: '2',
  d: '3', e: '3', f: '3',
  g: '4', h: '4', i: '4',
  j: '5', k: '5', l: '5',
  m: '6', n: '6', o: '6',
  p: '7', q: '7', r: '7', s: '7',
  t: '8', u: '8', v: '8',
  w: '9', x: '9', y: '9', z: '9',
};

export function toT9Digits(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map((ch) => T9_MAP[ch] ?? ch)
    .join('');
}

export function cleanDigitsForExternalApp(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

export function triggerHaptic(durationMs = 16): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore unsupported devices
    }
  }
}

export interface CountryDialCode {
  code: string;
  name: string;
}

export const COUNTRY_CODES: CountryDialCode[] = [
  { code: '+880', name: 'Bangladesh' },
  { code: '+1', name: 'United States' },
  { code: '+44', name: 'United Kingdom' },
  { code: '+91', name: 'India' },
  { code: '+971', name: 'United Arab Emirates' },
  { code: '+966', name: 'Saudi Arabia' },
  { code: '+60', name: 'Malaysia' },
  { code: '+65', name: 'Singapore' },
];

export function exportContactsAsVcf(
  contacts: { name: string; phone: string; email?: string; company?: string }[]
): string {
  return contacts
    .map((c) => {
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${c.name}`,
        `TEL;TYPE=CELL:${c.phone}`,
      ];
      if (c.email) lines.push(`EMAIL:${c.email}`);
      if (c.company) lines.push(`ORG:${c.company}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    })
    .join('\r\n');
}

export function parseVcfContacts(
  text: string
): { name: string; phone: string; email?: string; company?: string }[] {
  const results: { name: string; phone: string; email?: string; company?: string }[] = [];
  const cards = text.split(/BEGIN:VCARD/i).slice(1);
  for (const card of cards) {
    const fn = card.match(/^FN[^:]*:(.+)$/im)?.[1]?.trim();
    const tel = card.match(/^TEL[^:]*:(.+)$/im)?.[1]?.trim();
    const email = card.match(/^EMAIL[^:]*:(.+)$/im)?.[1]?.trim();
    const org = card.match(/^ORG[^:]*:(.+)$/im)?.[1]?.trim();
    if (fn && tel) {
      results.push({ name: fn, phone: tel, email, company: org });
    }
  }
  return results;
}
