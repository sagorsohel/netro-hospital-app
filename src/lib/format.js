const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** ৳1,25,000 (Bangladeshi grouping) */
export const taka = (v, digits = 0) =>
  `৳${num(v).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

/** 1.2L / 45k for tight spaces */
export const shortTaka = (v) => {
  const a = Math.abs(num(v));
  const s = a >= 10000000 ? `${(a / 10000000).toFixed(1)}Cr` : a >= 100000 ? `${(a / 100000).toFixed(1)}L` : a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : `${Math.round(a)}`;
  return `৳${num(v) < 0 ? '−' : ''}${s}`;
};

export const percent = (v) => `${num(v).toFixed(num(v) % 1 === 0 ? 0 : 2)}%`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-04" or ISO -> "04 Dec 2026" ; anything else is shown as-is */
export const prettyDate = (v) => {
  if (!v) return '—';
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(v);
  return `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
};

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'S';

export const titleCase = (v) =>
  String(v || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** { house, area, postalCode, zilla, division } -> one line */
export const addressLine = (a) => {
  if (!a || typeof a !== 'object') return '';
  return [a.house, a.area, a.zilla, a.division, a.postalCode].filter(Boolean).join(', ');
};

export { num };
