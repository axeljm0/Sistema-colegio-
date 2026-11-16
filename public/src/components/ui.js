/* Widgets de UI: badges, encabezados, tabla, estados vacíos, campos. */
import { h } from '../core/dom.js';
import { STATUS_BADGES } from '../core/constants.js';

export function statusBadge(status) {
  const [label, cls] = STATUS_BADGES[status] || [status || '—', 'badge-neutral'];
  return h('span', { class: `badge ${cls}` }, label);
}

export function pageHeader(title, subtitle, ...actions) {
  return h('div', { class: 'page-header' },
    h('div', {},
      h('h1', {}, title),
      subtitle ? h('p', { class: 'page-sub' }, subtitle) : null,
    ),
    actions.length ? h('div', { class: 'page-actions' }, ...actions) : null,
  );
}

export function loadingBlock(message = 'Cargando…') {
  return h('div', { class: 'loading-block' },
    h('div', { class: 'spinner spinner-lg', role: 'status', 'aria-label': 'Cargando' }),
    h('p', {}, message),
  );
}

export function emptyBlock(message, icon = '📋') {
  return h('div', { class: 'empty-block' },
    h('div', { class: 'empty-icon', 'aria-hidden': 'true' }, icon),
    h('p', {}, message),
  );
}

export function statCard(label, value, meta, tone = '') {
  return h('div', { class: `stat-card ${tone}` },
    h('span', { class: 'stat-label' }, label),
    h('span', { class: 'stat-value' }, value),
    meta ? h('span', { class: 'stat-meta' }, meta) : null,
  );
}

export function alert(kind, message) {
  return h('div', { class: `alert alert-${kind}`, role: 'alert' }, message);
}

/* Campos de formulario declarativos. */
export function field(labelText, inputEl, hint) {
  const wrap = h('div', { class: 'form-field' },
    h('label', { for: inputEl.id || '' }, labelText),
    inputEl,
  );
  if (hint) wrap.appendChild(h('div', { class: 'hint' }, hint));
  return wrap;
}

export function textInput(id, opts = {}) {
  return h('input', { type: opts.type || 'text', id, placeholder: opts.placeholder || '', value: opts.value ?? '', required: opts.required || false, autocomplete: opts.autocomplete || 'off' });
}

export function selectInput(id, options, selected, opts = {}) {
  const select = h('select', { id, disabled: opts.disabled || false },
    opts.placeholder ? h('option', { value: '' }, opts.placeholder) : null,
    options.map(([value, label]) => h('option', { value, selected: value === selected }, label)),
  );
  return select;
}

export function checkboxInput(id, label, checked) {
  return h('div', { class: 'checkbox-row' },
    h('input', { type: 'checkbox', id, checked }),
    h('label', { for: id }, label),
  );
}

/* Tabla declarativa: columns = [{label, class, render(row)}]. */
export function dataTable({ columns, rows, empty, onRowClick }) {
  if (!rows.length) {
    return empty || emptyBlock('No hay registros para mostrar.');
  }
  const thead = h('thead', {},
    h('tr', {}, columns.map((c) => h('th', { class: c.class || '' }, c.label))),
  );
  const tbody = h('tbody', {}, rows.map((row, index) => {
    const tr = h('tr', { class: onRowClick ? 'row-clickable' : '' },
      columns.map((c) => h('td', { class: c.class || '' }, c.render(row, index))),
    );
    if (onRowClick) {
      tr.style.cursor = 'pointer';
      tr.addEventListener('click', () => onRowClick(row));
    }
    return tr;
  }));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' }, thead, tbody));
}

/* Tabs: items = [{id, label, active}]; onChange(tabId). */
export function tabs(items, onChange) {
  const bar = h('div', { class: 'tabs', role: 'tablist' });
  items.forEach((item) => {
    const btn = h('button', {
      class: `tab-btn ${item.active ? 'active' : ''}`,
      type: 'button',
      role: 'tab',
      onclick: () => onChange(item.id),
    }, item.label);
    btn.dataset.tabId = item.id;
    bar.appendChild(btn);
  });
  return bar;
}

export function setActiveTab(bar, tabId) {
  bar.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabId === tabId);
  });
}

/* Botón con estado de carga integrado. */
export function busyButton(btn, busyText = 'Procesando…') {
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '';
  btn.appendChild(h('span', { class: 'spinner' }));
  btn.appendChild(document.createTextNode(' ' + busyText));
  return function reset() {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  };
}

export function csvExport(filename, headers, rows) {
  const lines = [headers, ...rows]
    .map((r) => r.map((cell) => {
      const value = cell == null ? '' : String(cell);
      return /[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(';'))
    .join('\n');
  const blob = new Blob(['\ufeff' + lines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
