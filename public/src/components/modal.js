/* Modales reutilizables (incluye confirmación). */
import { h } from '../core/dom.js';

export function openModal({ title, body, footer, size = '' }) {
  const overlay = h('div', { class: 'modal-overlay', role: 'dialog', 'aria-modal': 'true' });
  const modal = h('div', { class: `modal ${size}` });
  const closeBtn = h('button', { class: 'modal-close', 'aria-label': 'Cerrar', type: 'button' }, '×');

  modal.appendChild(h('div', { class: 'modal-header' }, h('h3', {}, title), closeBtn));
  const bodyEl = h('div', { class: 'modal-body' });
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.innerHTML = body || '';
  modal.appendChild(bodyEl);
  if (footer) modal.appendChild(h('div', { class: 'modal-footer' }, ...footer));
  overlay.appendChild(modal);

  function close() { overlay.remove(); }
  closeBtn.addEventListener('click', close);
  document.body.appendChild(overlay);
  const firstInput = bodyEl.querySelector('input, select, textarea, button');
  if (firstInput) firstInput.focus();
  return { close, body: bodyEl, modal, overlay };
}

/* Devuelve true/false; cancelar (botón, overlay o Escape) = false. */
export function confirmDialog({ title = 'Confirmar', message, okLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };

    const { close, overlay } = openModal({
      title,
      size: 'modal-sm',
      body: h('p', { class: 'text-sm' }, message),
      footer: [
        h('button', {
          class: 'btn btn-secondary', type: 'button',
          onclick: () => { done(false); close(); },
        }, 'Cancelar'),
        h('button', {
          class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button',
          onclick: () => { done(true); close(); },
        }, okLabel),
      ],
    });

    overlay.addEventListener('click', (e) => { if (e.target === overlay) { done(false); close(); } });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape' && document.body.contains(overlay)) {
        done(false);
        close();
        document.removeEventListener('keydown', esc);
      }
    });
  });
}
