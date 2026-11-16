/* Validadores simples de formularios. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value) { return EMAIL_RE.test(String(value || '').trim()); }

export function isRNC(value) {
  const digits = String(value || '').replace(/[^0-9-]/g, '').replace(/-/g, '');
  return digits.length === 9 || digits.length === 11;
}

export function isCedula(value) {
  const digits = String(value || '').replace(/[^0-9-]/g, '').replace(/-/g, '');
  return digits.length === 11;
}

export function isPositiveAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

export function requireFields(values, labels) {
  const missing = [];
  for (const [field, label] of Object.entries(labels)) {
    const v = values[field];
    if (v == null || String(v).trim() === '') missing.push(label);
  }
  return missing;
}
