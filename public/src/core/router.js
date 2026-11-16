/* Router hash simple: '#/students/:id?query' → módulo registrado. */
import { clear, h } from './dom.js';
import { can } from './session.js';

const routes = new Map();

export function register(pattern, module) {
  routes.set(pattern, module);
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/dashboard';
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const query = {};
  if (queryPart) {
    for (const pair of queryPart.split('&')) {
      const [key, value] = pair.split('=');
      if (key) query[decodeURIComponent(key)] = decodeURIComponent(value || '');
    }
  }
  return { segments, query, path: pathPart };
}

function matchRoute(segments) {
  for (const [pattern, module] of routes.entries()) {
    const patSegs = pattern.split('/').filter(Boolean);
    if (patSegs.length !== segments.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < patSegs.length; i++) {
      const pat = patSegs[i];
      const seg = segments[i];
      if (pat.startsWith(':')) params[pat.slice(1)] = decodeURIComponent(seg);
      else if (pat !== seg) { ok = false; break; }
    }
    if (ok) return { module, params };
  }
  return null;
}

export async function render() {
  const container = document.getElementById('page-content');
  if (!container) return;
  const { segments, query } = parseHash();
  const match = matchRoute(segments);

  clear(container);

  if (!match) {
    container.appendChild(h('div', { class: 'empty-block' },
      h('div', { class: 'empty-icon', 'aria-hidden': 'true' }, '🧭'),
      h('h3', {}, 'Página no encontrada'),
      h('p', {}, 'La ruta "' + (segments.join('/') || '') + '" no existe.'),
      h('a', { class: 'btn btn-primary mt-4', href: '#/dashboard' }, 'Ir al panel'),
    ));
    return;
  }

  const { module, params } = match;
  if (module.perm && !can(module.perm)) {
    container.appendChild(h('div', { class: 'empty-block' },
      h('div', { class: 'empty-icon', 'aria-hidden': 'true' }, '🔒'),
      h('h3', {}, 'Acceso restringido'),
      h('p', {}, 'Tu rol no tiene permisos para este módulo.'),
    ));
    return;
  }

  const loading = h('div', { class: 'loading-block' },
    h('div', { class: 'spinner spinner-lg', role: 'status', 'aria-label': 'Cargando' }),
    h('p', {}, 'Cargando…'),
  );
  container.appendChild(loading);

  try {
    await module.render(container, params, query);
  } catch (err) {
    console.error('Error en módulo:', err);
    clear(container).appendChild(h('div', { class: 'alert alert-danger' },
      'Error al cargar el módulo: ' + (err && err.message ? err.message : 'desconocido')));
  }
}

export function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

window.addEventListener('hashchange', () => {
  const { segments } = parseHash();
  const match = matchRoute(segments);
  if (match && match.module.perm) {
    document.querySelectorAll('.nav-item').forEach((el) => {
      const target = el.getAttribute('href');
      el.classList.toggle('active', target && ('#' + segments[0]) === target.split('?')[0].split('/').slice(0, 2).join('/'));
    });
  }
  render();
});
