/* Utilidades de formato (es-DO): moneda, fechas, nombres. */

const currencyFmt = new Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP' });
const numberFmt = new Intl.NumberFormat('es-DO');

export function formatCurrency(value) {
  const n = Number(value || 0);
  return currencyFmt.format(Number.isFinite(n) ? n : 0);
}

export function formatNumber(value) { return numberFmt.format(Number(value || 0)); }

export function toJsDate(value) {
  if (!value) return null;
  if (value.toDate) return value.toDate();
  if (value.seconds != null) return new Date(value.seconds * 1000);
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDate(value) {
  const d = toJsDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('es-DO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(value) {
  const d = toJsDate(value);
  if (!d) return '—';
  return d.toLocaleString('es-DO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatMonth(value) {
  const d = toJsDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('es-DO', { month: 'short', year: 'numeric' });
}

export function todayInput() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function inputToDate(value) {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isOverdue(charge, now = new Date()) {
  const due = toJsDate(charge.dueDate);
  if (!due) return false;
  return (charge.status === 'PENDING' || charge.status === 'PARTIAL') && due < now;
}

export function chargeBalance(charge) {
  const amount = Number(charge.amount || 0);
  const paid = Number(charge.paidAmount || 0);
  return Math.max(0, amount - paid);
}

export function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
