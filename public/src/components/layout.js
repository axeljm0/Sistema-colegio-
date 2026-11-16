/* Shell de la aplicación: sidebar + header + contenedor de página. */
import { h, clear } from '../core/dom.js';
import { NAV, navIcon } from '../core/constants.js';
import { can, profile, school, signOutUser } from '../core/session.js';
import { initials } from '../utils/format.js';
import { toast } from './toast.js';

export function renderShell(root) {
  const p = profile();
  const sch = school();

  const navEl = h('nav', { class: 'sidebar-nav' });
  for (const item of NAV) {
    if (item.section) {
      navEl.appendChild(h('div', { class: 'nav-section' }, item.section));
      continue;
    }
    if (item.perm && !can(item.perm)) continue;
    navEl.appendChild(h('a', {
      class: 'nav-item',
      href: item.route,
    },
      h('span', { html: navIcon(item.icon) }),
      item.label,
    ));
  }

  const sidebar = h('aside', { class: 'sidebar' },
    h('div', { class: 'sidebar-brand' },
      h('div', { class: 'sidebar-logo', 'aria-hidden': 'true' }, 'A'),
      h('div', { class: 'sidebar-brand-text' },
        h('div', { class: 'brand-name' }, 'Axverse School'),
        h('div', { class: 'brand-sub' }, sch ? sch.name : 'Plataforma'),
      ),
    ),
    navEl,
    h('div', { class: 'sidebar-footer' }, 'Axverse Technologies © 2026'),
  );

  const backdrop = h('div', { class: 'sidebar-backdrop' });
  const menuToggle = h('button', {
    class: 'header-btn menu-toggle', 'aria-label': 'Abrir menú', type: 'button',
    onclick: () => {
      const open = sidebar.classList.toggle('open');
      backdrop.classList.toggle('show', open);
    },
  }, h('span', { html: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>' }));
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  });

  const userBtn = h('button', {
    class: 'btn btn-ghost btn-sm', type: 'button',
    onclick: async () => {
      try { await signOutUser(); location.href = './login.html'; }
      catch (e) { toast.error('No se pudo cerrar la sesión.'); }
    },
  },
    h('span', { html: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M17 7l-1.41 1.41L17.17 10H9v2h8.17l-1.58 1.58L17 15l4-4zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" fill="currentColor"/></svg>' }),
    'Salir',
  );

  const header = h('header', { class: 'app-header' },
    menuToggle,
    h('div', { class: 'header-school', title: sch ? sch.name : '' }, sch ? sch.name : 'Axverse School'),
    h('div', { class: 'header-spacer' }),
    h('div', { class: 'header-user' },
      h('div', { class: 'user-info' },
        h('div', { class: 'user-name' }, p.displayName || 'Usuario'),
        h('div', { class: 'user-role' }, p.role || ''),
      ),
      h('div', { class: 'avatar' }, initials(p.displayName)),
      userBtn,
    ),
  );

  const content = h('main', { class: 'page-content', id: 'page-content' });
  const appMain = h('div', { class: 'app-main' }, header, content);

  clear(root);
  root.appendChild(h('div', { class: 'app-shell' }, sidebar, backdrop, appMain));
  return content;
}

export function markActiveNav() {
  const path = location.hash.split('?')[0].split('/').slice(0, 2).join('/');
  document.querySelectorAll('.nav-item').forEach((el) => {
    const href = el.getAttribute('href') || '';
    el.classList.toggle('active', href.startsWith(path) && path !== '');
  });
}
