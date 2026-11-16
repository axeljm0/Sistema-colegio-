/* Módulo: Reportes — resúmenes financieros, pagos y auditoría. */
import { db } from '../config/firebase.js';
import {
  collection, query, where, orderBy, getDocs, limit,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { schoolId, can } from '../core/session.js';
import { h } from '../core/dom.js';
import {
  pageHeader, dataTable, emptyBlock, statCard, statusBadge, tabs, setActiveTab, csvExport, selectInput, field, busyButton, alert,
} from '../components/ui.js';
import { listAuditLogs } from '../services/schools.service.js';
import { chargesRepo } from '../services/academic.service.js';
import { formatCurrency, formatDate, formatDateTime, toJsDate } from '../utils/format.js';
import { PAYMENT_METHODS } from '../core/constants.js';

export const title = 'Reportes';
export const perm = 'reports:read';

const TAB_LIST = [
  ['financial', 'Resumen financiero'],
  ['payments', 'Pagos por método'],
  ['audit', 'Auditoría'],
];

export async function render(container, params, query) {
  const sid = schoolId();
  const activeTab = TAB_LIST.some(([id]) => id === query.tab) ? query.tab : 'financial';

  container.appendChild(pageHeader('Reportes', 'Resúmenes administrativos y financieros'));

  const tabBar = tabs(TAB_LIST.map(([id, label]) => ({ id, label, active: id === activeTab })), (id) => {
    location.hash = '#/reports?tab=' + id;
  });
  container.appendChild(tabBar);
  const content = h('div', {});
  container.appendChild(content);
  await loadTab(activeTab);

  async function loadTab(tab) {
    setActiveTab(tabBar, tab);
    content.innerHTML = '';
    content.appendChild(h('div', { class: 'loading-block' }, h('div', { class: 'spinner' })));
    try {
      if (tab === 'financial') await tabFinancial();
      else if (tab === 'payments') await tabPaymentsByMethod();
      else if (can('audit:read')) await tabAudit();
      else {
        content.innerHTML = '';
        content.appendChild(alert('info', 'Tu rol no tiene permiso para leer la auditoría.'));
      }
    } catch (err) {
      content.innerHTML = '';
      content.appendChild(alert('danger', 'Error al generar el reporte: ' + err.message));
    }
  }

  async function tabFinancial() {
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const ts = (d) => d;

    const [paymentsSnap, chargesSnap] = await Promise.all([
      getDocs(query(collection(db, 'schools', sid, 'payments'), where('status', '==', 'APPLIED'), where('paymentDate', '>=', ts(yearStart)), orderBy('paymentDate', 'desc'), limit(1000))),
      chargesRepo.list(sid, { filters: [where('status', 'in', ['PENDING', 'PARTIAL'])], max: 500 }),
    ]);

    const payments = paymentsSnap.docs.map((d) => d.data());
    const totalYear = payments.reduce((a, p) => a + Number(p.amount || 0), 0);

    const byMonth = new Map();
    for (const p of payments) {
      const d = toJsDate(p.paymentDate);
      if (!d) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      byMonth.set(key, (byMonth.get(key) || 0) + Number(p.amount || 0));
    }
    const monthRows = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));

    const pending = chargesSnap.reduce((a, c) => a + (Number(c.amount) - Number(c.paidAmount || 0)), 0);

    content.innerHTML = '';
    content.appendChild(h('div', { class: 'stats-grid' },
      statCard('Ingresos ' + now.getFullYear(), formatCurrency(totalYear), 'Pagos aplicados en el año', 'stat-success'),
      statCard('Cuentas por cobrar', formatCurrency(pending), 'Cargos abiertos'),
      statCard('Pagos del año', String(payments.length), 'Transacciones registradas'),
    ));

    content.appendChild(h('div', { class: 'card mt-6' },
      h('div', { class: 'card-header' },
        h('h3', {}, 'Ingresos por mes'),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          csvExport('ingresos-mes.csv', ['Mes', 'Total'], monthRows.map(([m, t]) => [m, t]));
        } }, 'Exportar CSV'),
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Mes', render: ([m]) => m },
          { label: 'Total cobrado', class: 'num', render: ([, t]) => formatCurrency(t) },
        ],
        rows: monthRows,
        empty: emptyBlock('Sin pagos registrados este año.', '📈'),
      })),
    ));
  }

  async function tabPaymentsByMethod() {
    const snap = await getDocs(query(collection(db, 'schools', sid, 'payments'), where('status', '==', 'APPLIED'), orderBy('paymentDate', 'desc'), limit(1000)));
    const payments = snap.docs.map((d) => d.data());

    const byMethod = new Map();
    for (const p of payments) {
      byMethod.set(p.method, (byMethod.get(p.method) || 0) + Number(p.amount || 0));
    }
    const rows = [...byMethod.entries()].map(([method, total]) => ({
      method,
      label: PAYMENT_METHODS.find(([k]) => k === method)?.[1] || method,
      count: payments.filter((p) => p.method === method).length,
      total,
    }));

    content.innerHTML = '';
    content.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' },
        h('h3', {}, 'Pagos por método de pago'),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          csvExport('pagos-metodo.csv', ['Método', 'Transacciones', 'Total'], rows.map((r) => [r.method, r.count, r.total]));
        } }, 'Exportar CSV'),
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Método', render: (r) => r.label },
          { label: 'Transacciones', render: (r) => String(r.count) },
          { label: 'Total', class: 'num', render: (r) => formatCurrency(r.total) },
        ],
        rows,
        empty: emptyBlock('Sin pagos registrados.', '💳'),
      })),
    ));
  }

  async function tabAudit() {
    const logs = await listAuditLogs(sid, { max: 80 });
    content.innerHTML = '';
    content.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' }, h('h3', {}, `Auditoría (${logs.length} entradas recientes)`)),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Fecha', render: (l) => formatDateTime(l.createdAt) },
          { label: 'Usuario', render: (l) => l.actorEmail || l.actorUid || '—' },
          { label: 'Acción', render: (l) => h('span', { class: 'font-medium' }, l.action) },
          { label: 'Entidad', render: (l) => `${l.entity}${l.entityId ? ' · ' + l.entityId.slice(0, 8) : ''}` },
          { label: 'Detalle', render: (l) => l.changes ? h('span', { class: 'text-xs text-muted' }, JSON.stringify(l.changes).slice(0, 80)) : '—' },
        ],
        rows: logs,
        empty: emptyBlock('Sin eventos de auditoría.', '📜'),
      })),
    ));
  }
}
