/* Toasts (notificaciones emergentes). */
import { h } from '../core/dom.js';

let container = null;

function ensureContainer() {
  if (!container) {
    container = h('div', { class: 'toast-container', 'aria-live': 'polite' });
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(message, type = 'info', timeout = 4000) {
  const box = ensureContainer();
  const toast = h('div', { class: `toast toast-${type}`, role: 'status' }, message);
  box.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 200ms';
    setTimeout(() => toast.remove(), 220);
  }, timeout);
}

export const toast = {
  success: (m) => showToast(m, 'success'),
  error: (m) => showToast(m, 'error'),
  info: (m) => showToast(m, 'info'),
  warning: (m) => showToast(m, 'warning'),
};
