/* Módulo: Panel general — métricas reales desde Firestore. */
import { db } from '../config/firebase.js';
import {
  collection, query, where, getCountFromServer, getAggregateFromServer, sum,
  getDocs, orderBy, limit, Timestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { schoolId } from '../core/session.js';
import { h } from '../core/dom.js';
import { pageHeader, statCard, dataTable, statusBadge, emptyBlock } from '../components/ui.js';
import { formatCurrency, formatDate, toJsDate } from '../utils/format.js';

export const title = 'Panel general';
export const perm = null;

function sub(name) {
  return collection(db, 'schools', schoolId(), name);
}

async function countOf(filters) {
  const snap = await getCountFromServer(query(sub('students'), ...filters));
  return snap.data().count;
}

export async function render(container) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  container.appendChild(pageHeader('Panel general', 'Resumen operativo y financiero de la institución'));

  const grid = h('div', { class: 'stats-grid' });
  container.appendChild(grid);

  const recentCard = h('div', { class: 'card mt-6' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Últimos pagos registrados')),
    h('div', { class: 'card-body flush' }, h('div', { class: 'loading-block' }, h('div', { class: 'spinner' }))),
  );
  const overdueCard = h('div', { class: 'card mt-4' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Cargos vencidos (próximos)')),
    h('div', { class: 'card-body flush' }, h('div', { class: 'loading-block' }, h('div', { class: 'spinner' }))),
  );
  container.appendChild(recentCard);
  container.appendChild(overdueCard);

  // Métricas en paralelo (los errores individuales no rompen el panel).
  const results = await Promise.allSettled([
    countOf([where('status', '==', 'ACTIVE')]),
    getAggregateFromServer(query(sub('studentCharges'), where('status', 'in', ['PENDING', 'PARTIAL'])), {
      aggregateField: 'openAmount', accumulator: sum('amount'),
    }),
    getAggregateFromServer(query(sub('studentCharges'), where('status', 'in', ['PENDING', 'PARTIAL'])), {
      aggregateField: 'openPaid', accumulator: sum('paidAmount'),
    }),
    getAggregateFromServer(query(sub('payments'), where('status', '==', 'APPLIED')), {
      aggregateField: 'totalSum', accumulator: sum('amount'),
    }),
    getAggregateFromServer(query(sub('payments'), where('status', '==', 'APPLIED'), where('paymentDate', '>=', Timestamp.fromDate(startOfMonth))), {
      aggregateField: 'monthSum', accumulator: sum('amount'),
    }),
    getCountFromServer(query(sub('studentCharges'), where('status', 'in', ['PENDING', 'PARTIAL']))),
  ]);

  const [activeCount, openAmountAgg, openPaidAgg, totalPaidAgg, monthPaidAgg, pendingCount] = results.map(
    (r) => (r.status === 'fulfilled' ? r.value : null),
  );

  grid.appendChild(statCard(
    'Estudiantes activos',
    activeCount ? String(activeCount.data().count) : '—',
    'Inscritos con estado activo',
  ));

  const openAmount = openAmountAgg ? openAmountAgg.data().openAmount || 0 : null;
  const openPaid = openPaidAgg ? openPaidAgg.data().openPaid || 0 : 0;
  const pendingValue = openAmount != null ? openAmount - openPaid : null;
  grid.appendChild(statCard(
    'Cuentas por cobrar',
    pendingValue != null ? formatCurrency(pendingValue) : '—',
    'Cargos pendientes y parciales',
  ));

  const totalPaid = totalPaidAgg ? totalPaidAgg.data().totalSum || 0 : null;
  grid.appendChild(statCard(
    'Pagos recibidos (histórico)',
    totalPaid != null ? formatCurrency(totalPaid) : '—',
    'Pagos aplicados',
    'stat-success',
  ));

  const monthPaid = monthPaidAgg ? monthPaidAgg.data().monthSum || 0 : null;
  grid.appendChild(statCard(
    'Ingresos del mes',
    monthPaid != null ? formatCurrency(monthPaid) : '—',
    now.toLocaleDateString('es-DO', { month: 'long', year: 'numeric' }),
    'stat-success',
  ));

  grid.appendChild(statCard(
    'Cargos abiertos',
    pendingCount ? String(pendingCount.data().count) : '—',
    'Pendientes de pago total o parcial',
    'stat-danger',
  ));

  // Tabla de últimos pagos
  try {
    const paymentsSnap = await getDocs(query(sub('payments'), orderBy('paymentDate', 'desc'), limit(8)));
    const rows = paymentsSnap.docs.map((d) => d.data());
    recentCard.querySelector('.card-body').innerHTML = '';
    recentCard.querySelector('.card-body').appendChild(rows.length
      ? dataTable({
          columns: [
            { label: 'Fecha', render: (r) => formatDate(r.paymentDate) },
            { label: 'Monto', class: 'num', render: (r) => formatCurrency(r.amount) },
            { label: 'Método', render: (r) => r.method || '—' },
            { label: 'Estado', render: (r) => statusBadge(r.status) },
          ],
          rows,
          empty: emptyBlock('Aún no hay pagos registrados.', '💳'),
        })
      : emptyBlock('Aún no hay pagos registrados.', '💳'));
  } catch (e) {
    recentCard.querySelector('.card-body').innerHTML = '';
    recentCard.querySelector('.card-body').appendChild(emptyBlock('No se pudieron cargar los pagos.'));
  }

  // Cargos vencidos próximos
  try {
    const chargesSnap = await getDocs(query(
      sub('studentCharges'),
      where('status', 'in', ['PENDING', 'PARTIAL']),
      orderBy('dueDate', 'asc'),
      limit(8),
    ));
    const rows = chargesSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => toJsDate(c.dueDate) < now);
    overdueCard.querySelector('.card-body').innerHTML = '';
    overdueCard.querySelector('.card-body').appendChild(rows.length
      ? dataTable({
          columns: [
            { label: 'Vence', render: (r) => formatDate(r.dueDate) },
            { label: 'Saldo', class: 'num', render: (r) => formatCurrency((r.amount || 0) - (r.paidAmount || 0)) },
            { label: 'Estado', render: (r) => statusBadge(r.status) },
            { label: 'Concepto', render: (r) => r.conceptName || '—' },
          ],
          rows,
          empty: emptyBlock('Sin cargos vencidos. ¡Excel!', '✅'),
        })
      : emptyBlock('Sin cargos vencidos. ¡Excel!', '✅'));
  } catch (e) {
    overdueCard.querySelector('.card-body').innerHTML = '';
    overdueCard.querySelector('.card-body').appendChild(emptyBlock('No se pudieron cargar los cargos.'));
  }
}
