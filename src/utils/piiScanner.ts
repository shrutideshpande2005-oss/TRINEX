export interface PiiFinding {
  id: string;
  type: 'Aadhaar Number' | 'PAN Card' | 'Indian Mobile' | 'UPI ID' | 'Email Address' | 'IFSC Code' | 'Passport (IN)';
  value: string;
  masked: string;
  validChecksum: boolean | null;
  sensitivity: 'Critical' | 'High' | 'Moderate';
  dpdpNote: string;
  start: number;
  end: number;
}

// Verhoeff algorithm tables used by UIDAI for real Aadhaar checksum validation
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function validateVerhoeff(numStr: string): boolean {
  const clean = numStr.replace(/\D/g, '');
  if (clean.length !== 12 || /^[01]/.test(clean)) return false;
  let c = 0;
  const digits = clean.split('').reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
  }
  return c === 0;
}

function maskGeneric(value: string, visibleEnd = 4): string {
  if (value.length <= visibleEnd) return '*'.repeat(value.length);
  return 'X'.repeat(Math.max(4, value.length - visibleEnd)) + value.slice(-visibleEnd);
}

export function scanIndianPii(input: string): {
  findings: PiiFinding[];
  maskedText: string;
  riskScore: number;
} {
  const patterns: Array<{
    type: PiiFinding['type'];
    regex: RegExp;
    sensitivity: PiiFinding['sensitivity'];
    dpdpNote: string;
    mask: (v: string) => string;
    checksum?: ((v: string) => boolean | null) | null;
  }> = [
    {
      type: 'Aadhaar Number',
      regex: /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g,
      sensitivity: 'Critical',
      dpdpNote: 'DPDP Sec 8(5) + UIDAI Data Vault mandatory; tokenize & mask first 8 digits.',
      mask: (v) => `XXXX-XXXX-${v.replace(/\D/g, '').slice(-4)}`,
      checksum: (v) => validateVerhoeff(v),
    },
    {
      type: 'PAN Card',
      regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
      sensitivity: 'Critical',
      dpdpNote: 'Financial identifier under DPDP Sec 8(5) & Income Tax Act confidentiality.',
      mask: (v) => `${v.slice(0, 2)}XXXXX${v.slice(-3)}`,
      checksum: null,
    },
    {
      type: 'Passport (IN)',
      regex: /\b[A-PR-WY][1-9]\d\s?\d{4}[1-9]\b/g,
      sensitivity: 'Critical',
      dpdpNote: 'High-impact government identity document; restrict cross-border exposure.',
      mask: (v) => `${v.slice(0, 1)}XXXXXX${v.slice(-1)}`,
      checksum: null,
    },
    {
      type: 'IFSC Code',
      regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
      sensitivity: 'High',
      dpdpNote: 'Banking routing metadata; tie to encrypted financial ledger.',
      mask: (v) => `${v.slice(0, 4)}0XXXX${v.slice(-2)}`,
      checksum: null,
    },
    {
      type: 'UPI ID',
      regex: /\b[a-zA-Z0-9._-]{3,}@(okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi|apl)\b/gi,
      sensitivity: 'High',
      dpdpNote: 'Payment handle linked to financial identity; require explicit purpose binding.',
      mask: (v) => {
        const [u, h] = v.split('@');
        return `${u.slice(0, 2)}***@${h}`;
      },
      checksum: null,
    },
    {
      type: 'Email Address',
      regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
      sensitivity: 'Moderate',
      dpdpNote: 'Contact PII under DPDP Sec 2(t); map to notice & withdrawal workflows.',
      mask: (v) => {
        const [u, d] = v.split('@');
        return `${u.slice(0, 2)}***@${d}`;
      },
      checksum: null,
    },
    {
      type: 'Indian Mobile',
      regex: /(?:\+91[\s-]?|0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g,
      sensitivity: 'High',
      dpdpNote: 'Primary Data Principal identifier; enforce consent-gated messaging.',
      mask: (v) => `+91-XXXXXX${v.replace(/\D/g, '').slice(-4)}`,
      checksum: null,
    },
  ];

  const raw: PiiFinding[] = [];
  const occupied: Array<[number, number]> = [];

  for (const p of patterns) {
    const matches = Array.from(input.matchAll(p.regex));
    for (const m of matches) {
      if (m.index === undefined) continue;
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = occupied.some(([s, e]) => start < e && end > s);
      if (overlaps) continue;
      occupied.push([start, end]);
      raw.push({
        id: `${p.type}-${start}-${end}`,
        type: p.type,
        value: m[0],
        masked: p.mask ? p.mask(m[0]) : maskGeneric(m[0]),
        validChecksum: p.checksum ? p.checksum(m[0]) : null,
        sensitivity: p.sensitivity,
        dpdpNote: p.dpdpNote,
        start,
        end,
      });
    }
  }

  raw.sort((a, b) => a.start - b.start);

  let maskedText = '';
  let cursor = 0;
  for (const f of raw) {
    maskedText += input.slice(cursor, f.start);
    maskedText += `[${f.type.toUpperCase().split(' ')[0]}:${f.masked}]`;
    cursor = f.end;
  }
  maskedText += input.slice(cursor);

  const weight = raw.reduce((sum, f) => {
    if (f.sensitivity === 'Critical') return sum + 28;
    if (f.sensitivity === 'High') return sum + 16;
    return sum + 8;
  }, 0);

  return {
    findings: raw,
    maskedText,
    riskScore: Math.min(100, weight),
  };
}
