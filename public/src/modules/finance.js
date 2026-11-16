/* Módulo: Finanzas — conceptos, cargos, registro de pagos y cuentas por cobrar. */
import { db, functions } from '../config/firebase.js';
import {
  collection, query, where, orderBy, getDocs, limit,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
import { schoolId, can } from '../core/session.js';
import { h } from '../core/dom.js';
import { openModal, confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput,
  statusBadge, alert, tabs, setActiveTab, checkboxInput, csvExport, busyButton as withBusy,
} from '../components/ui.js';
import { feeConceptsRepo, chargesRepo, listGrades, listSections, listStudents, studentsRepo } from '../services/academic.service.js';
import { audit } from '../services/schools.service.js';
import { formatCurrency, formatDate, inputToDate, todayInput, isOverdue, chargeBalance } from '../utils/format.js';
import { FREQUENCIES, PAYMENT_METHODS, NCF_TYPES } from '../core/constants.js';
import { mapFirebaseError } from '../core/errors.js';
import { AppError } from '../core/errors.js';

export const title = 'Finanzas';
export const perm = 'finance:read';

const TAB_LIST = [
  ['concepts', 'Conceptos de cobro'],
  ['charges', 'Cargos'],
  ['payments', 'Pagos'],
  ['receivables', 'Cuentas por cobrar'],
];

export async function render(container, params, query) {
  const sid = schoolId();
  const canManage = can('finance:manage');
  const canPay = can('payments:create');
  const activeTab = TAB_LIST.some(([id]) => id === query.tab) ? query.tab : 'concepts';

  const actions = [];
  if (canManage) {
    actions.push(h('button', { class: 'btn btn-primary', onclick: () => openConceptForm(sid) }, '+ Concepto'));
    actions.push(h('button', { class: 'btn btn-secondary', onclick: () => openGenerateChargesModal(sid) }, '⚡ Generar cargos'));
  }
  if (canPay) actions.push(h('button', { class: 'btn btn-secondary', onclick: () => openRegisterPaymentModal(sid) }, '💵 Registrar pago'));

  container.appendChild(pageHeader('Finanzas y cobros', 'Mensualidades, cargos, pagos y cuentas por cobrar', ...actions));

  const tabBar = tabs(TAB_LIST.map(([id, label]) => ({ id, label, active: id === activeTab })), (id) => {
    location.hash = '#/finance?tab=' + id;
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
      if (tab === 'concepts') await tabConcepts();
      else if (tab === 'charges') await tabCharges();
      else if (tab === 'payments') await tabPayments();
      else await tabReceivables();
    } catch (err) {
      content.innerHTML = '';
      content.appendChild(alert('danger', 'Error al cargar: ' + err.message));
    }
  }

  /* ---------- Conceptos ---------- */
  async function tabConcepts() {
    const concepts = await feeConceptsRepo.list(sid, { orderBy: 'name', orderDir: 'asc' });
    content.innerHTML = '';
    content.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' }, h('h3', {}, `Conceptos de cobro (${concepts.length})`)),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Concepto', render: (c) => c.name },
          { label: 'Código', render: (c) => c.code || '—' },
          { label: 'Monto', class: 'num', render: (c) => formatCurrency(c.amount) },
          { label: 'Frecuencia', render: (c) => FREQUENCIES.find(([k]) => k === c.frequency)?.[1] || c.frequency || '—' },
          { label: 'ITBIS', render: (c) => c.taxable ? h('span', { class: 'badge badge-info' }, 'Gravado 18%') : h('span', { class: 'badge badge-neutral' }, 'Exento') },
          {
            label: 'Acciones', class: 'actions-cell',
            render: (c) => canManage
              ? h('div', { class: 'actions-cell' },
                  h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openConceptForm(sid, c) }, 'Editar'),
                  h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
                    const ok = await confirmDialog({ title: 'Eliminar concepto', message: `¿Eliminar "${c.name}"?`, okLabel: 'Eliminar', danger: true });
                    if (!ok) return;
                    try { await feeConceptsRepo.remove(sid, c.id); toast.success('Concepto eliminado.'); loadTab('concepts'); }
                    catch (err) { toast.error(err.message); }
                  } }, 'Eliminar'),
                )
              : '',
          },
        ],
        rows: concepts,
        empty: emptyBlock('Crea conceptos: mensualidad, inscripción, laboratorios, etc.', '🧾'),
      })),
    ));
  }

  /* ---------- Cargos ---------- */
  async function tabCharges() {
    const statusFilter = h('select', {},
      h('option', { value: '' }, 'Todos los estados'),
      ...['PENDING', 'PARTIAL', 'PAID', 'WAIVED'].map((s) => h('option', { value: s }, s === 'PENDING' ? 'Pendiente' : s === 'PARTIAL' ? 'Parcial' : s === 'PAID' ? 'Pagado' : 'Exonerado')),
    );
    const overdueOnly = h('input', { type: 'checkbox', id: 'overdue-only' });
    const bar = h('div', { class: 'filters-bar' },
      h('div', { class: 'form-field' }, statusFilter),
      h('div', { class: 'checkbox-row' }, overdueOnly, h('label', { for: 'overdue-only' }, 'Solo vencidos')),
    );
    const tableWrap = h('div', {});
    content.innerHTML = '';
    content.appendChild(bar);
    content.appendChild(tableWrap);

    let all = null;
    async function refresh() {
      tableWrap.innerHTML = '';
      tableWrap.appendChild(h('div', { class: 'loading-block' }, h('div', { class: 'spinner' })));
      if (!all) {
        all = await chargesRepo.list(sid, { orderBy: 'dueDate', orderDir: 'asc', max: 400 });
      }
      const statusVal = statusFilter.value;
      const now = new Date();
      let rows = all;
      if (statusVal) rows = rows.filter((c) => c.status === statusVal);
      if (overdueOnly.checked) rows = rows.filter((c) => isOverdue(c, now));
      tableWrap.innerHTML = '';
      tableWrap.appendChild(dataTable({
        columns: [
          { label: 'Estudiante', render: (c) => h('a', { href: `#/students/${c.studentId}`, class: 'row-link' }, c.studentName || c.studentId) },
          { label: 'Concepto', render: (c) => c.conceptName || '—' },
          { label: 'Monto', class: 'num', render: (c) => formatCurrency(c.amount) },
          { label: 'Saldo', class: 'num', render: (c) => formatCurrency(chargeBalance(c)) },
          { label: 'Vence', render: (c) => isOverdue(c, now) ? h('span', { class: 'badge badge-danger' }, formatDate(c.dueDate)) : formatDate(c.dueDate) },
          { label: 'Estado', render: (c) => statusBadge(c.status) },
        ],
        rows,
        empty: emptyBlock('Sin cargos que coincidan con el filtro.', '🧾'),
      }));
    }
    statusFilter.addEventListener('change', refresh);
    overdueOnly.addEventListener('change', refresh);
    await refresh();
  }

  /* ---------- Pagos ---------- */
  async function tabPayments() {
    const snap = await getDocs(query(
      collection(db, 'schools', sid, 'payments'),
      orderBy('paymentDate', 'desc'), limit(100),
    ));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    content.innerHTML = '';
    content.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' },
        h('h3', {}, `Últimos pagos (${rows.length})`),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          csvExport('pagos.csv', ['Fecha', 'Estudiante', 'Monto', 'Método', 'Referencia', 'Estado'],
            rows.map((r) => [formatDate(r.paymentDate), r.studentName || r.studentId, r.amount, r.method, r.reference || '', r.status]));
        } }, 'Exportar CSV'),
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Fecha', render: (p) => formatDate(p.paymentDate) },
          { label: 'Estudiante', render: (p) => h('a', { href: `#/students/${p.studentId}`, class: 'row-link' }, p.studentName || p.studentId) },
          { label: 'Monto', class: 'num', render: (p) => formatCurrency(p.amount) },
          { label: 'Método', render: (p) => PAYMENT_METHODS.find(([k]) => k === p.method)?.[1] || p.method },
          { label: 'Referencia', render: (p) => p.reference || '—' },
          { label: 'Factura', render: (p) => p.invoiceId ? h('a', { class: 'row-link', href: `#/invoices?detail=${p.invoiceId}` }, 'Ver') : '—' },
          { label: 'Estado', render: (p) => statusBadge(p.status) },
        ],
        rows,
        empty: emptyBlock('Aún no hay pagos registrados.', '💳'),
      })),
    ));
  }

  /* ---------- Cuentas por cobrar (morosos) ---------- */
  async function tabReceivables() {
    const all = await chargesRepo.list(sid, {
      filters: [where('status', 'in', ['PENDING', 'PARTIAL'])],
      orderBy: 'dueDate', orderDir: 'asc', max: 500,
    });
    const now = new Date();
    const overdue = all.filter((c) => isOverdue(c, now));
    const byStudent = new Map();
    for (const c of overdue) {
      const key = c.studentId;
      if (!byStudent.has(key)) byStudent.set(key, { studentId: key, name: c.studentName || key, total: 0, oldest: c.dueDate, count: 0 });
      const entry = byStudent.get(key);
      entry.total += chargeBalance(c);
      entry.count += 1;
    }
    const rows = [...byStudent.values()].sort((a, b) => b.total - a.total);

    content.innerHTML = '';
    content.appendChild(h('div', { class: 'stats-grid' },
      h('div', { class: 'stat-card stat-danger' },
        h('span', { class: 'stat-label' }, 'Total vencido'),
        h('span', { class: 'stat-value' }, formatCurrency(overdue.reduce((a, c) => a + chargeBalance(c), 0))),
      ),
      h('div', { class: 'stat-card' },
        h('span', { class: 'stat-label' }, 'Estudiantes con cargos vencidos'),
        h('span', { class: 'stat-value' }, String(rows.length)),
      ),
    ));
    content.appendChild(h('div', { class: 'card mt-4' },
      h('div', { class: 'card-header' },
        h('h3', {}, 'Estudiantes morosos'),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          csvExport('morosos.csv', ['Estudiante', 'Cargos vencidos', 'Total vencido', 'Vencimiento más antiguo'],
            rows.map((r) => [r.name, r.count, r.total, formatDate(r.oldest)]));
        } }, 'Exportar CSV'),
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Estudiante', render: (r) => h('a', { href: `#/students/${r.studentId}`, class: 'row-link' }, r.name) },
          { label: 'Cargos vencidos', render: (r) => String(r.count) },
          { label: 'Total vencido', class: 'num', render: (r) => formatCurrency(r.total) },
          { label: 'Más antiguo', render: (r) => formatDate(r.oldest) },
        ],
        rows,
        empty: emptyBlock('No hay cargos vencidos. ¡Excel!', '✅'),
      })),
    ));
  }
}

/* ---------- Formulario de concepto ---------- */
function openConceptForm(sid, existing = null) {
  const name = textInput('fc-name', { value: existing ? existing.name : '', placeholder: 'Mensualidad' });
  const code = textInput('fc-code', { value: existing ? existing.code || '' : '', placeholder: 'MEN-001' });
  const amount = h('input', { type: 'number', id: 'fc-amount', min: '0', step: '0.01', value: existing ? existing.amount ?? '' : '', placeholder: '0.00' });
  const frequency = selectInput('fc-freq', FREQUENCIES, existing ? existing.frequency : 'MENSUAL');
  const taxable = checkboxInput('fc-taxable', 'Concepto gravado con ITBIS (18%)', existing ? !!existing.taxable : false);

  const form = h('form', {},
    h('div', { class: 'form-row' }, field('Nombre *', name), field('Código', code)),
    h('div', { class: 'form-row' }, field('Monto (DOP) *', amount), field('Frecuencia', frequency)),
    h('div', { class: 'form-field' }, taxable),
  );

  const { close, body } = openModal({ title: existing ? 'Editar concepto' : 'Nuevo concepto de cobro', body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, existing ? 'Guardar' : 'Crear');
  saveBtn.addEventListener('click', async () => {
    const data = {
      name: name.value.trim(),
      code: code.value.trim() || null,
      amount: Number(amount.value),
      frequency: frequency.value,
      taxable: taxable.querySelector('input').checked,
    };
    if (!data.name || !(data.amount > 0)) { toast.error('Nombre y monto válidos son obligatorios.'); return; }
    const reset = busyButton(saveBtn, 'Guardando…');
    try {
      if (existing) await feeConceptsRepo.update(sid, existing.id, data);
      else await feeConceptsRepo.add(sid, data);
      await audit(existing ? 'feeConcept.update' : 'feeConcept.create', 'feeConcept', existing ? existing.id : null, { after: { name: data.name } });
      toast.success('Concepto guardado.');
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) { reset(); toast.error(err.message); }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}

/* ---------- Generar cargos masivos ---------- */
export async function openGenerateChargesModal(sid) {
  const [concepts, grades, sections] = await Promise.all([
    feeConceptsRepo.list(sid, { orderBy: 'name', orderDir: 'asc' }),
    listGrades(sid), listSections(sid),
  ]);
  if (!concepts.length) { toast.error('Primero crea un concepto de cobro.'); return; }

  const conceptSel = selectInput('gc-concept', concepts.map((c) => [c.id, `${c.name} · ${formatCurrency(c.amount)}`]), '');
  const scopeSel = selectInput('gc-scope', [['ALL', 'Todos los estudiantes matriculados'], ['GRADE', 'Por grado'], ['SECTION', 'Por sección']], 'ALL');
  const gradeSel = selectInput('gc-grade', grades.map((g) => [g.id, g.name]), '');
  const sectionSel = selectInput('gc-section', sections.map((s) => [s.id, `${s.name} · ${s.gradeName || ''}`]), '');
  const dueInput = h('input', { type: 'date', id: 'gc-due', value: todayInput() });
  gradeSel.closest('.form-field').classList.add('hidden');
  sectionSel.closest('.form-field').classList.add('hidden');

  scopeSel.addEventListener('change', () => {
    gradeSel.closest('.form-field').classList.toggle('hidden', scopeSel.value !== 'GRADE');
    sectionSel.closest('.form-field').classList.toggle('hidden', scopeSel.value !== 'SECTION');
  });

  const form = h('form', {},
    field('Concepto de cobro *', conceptSel),
    field('Alcance *', scopeSel),
    h('div', { class: 'form-field hidden' }, h('label', { for: 'gc-grade' }, 'Grado'), gradeSel),
    h('div', { class: 'form-field hidden' }, h('label', { for: 'gc-section' }, 'Sección'), sectionSel),
    field('Fecha de vencimiento *', dueInput),
  );

  const { close, body } = openModal({ title: 'Generar cargos masivos', body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Generar');
  btn.addEventListener('click', async () => {
    if (!conceptSel.value || !dueInput.value) { toast.error('Selecciona concepto y vencimiento.'); return; }
    if (scopeSel.value === 'GRADE' && !gradeSel.value) { toast.error('Selecciona el grado.'); return; }
    if (scopeSel.value === 'SECTION' && !sectionSel.value) { toast.error('Selecciona la sección.'); return; }
    const reset = busyButton(btn, 'Generando…');
    try {
      const fn = httpsCallable(functions, 'generateCharges');
      const result = await fn({
        conceptId: conceptSel.value,
        dueDate: dueInput.value,
        scope: scopeSel.value,
        gradeId: gradeSel.value || null,
        sectionId: sectionSel.value || null,
      });
      toast.success(`Cargos creados: ${result.data.created}. ${result.data.message || ''}`);
      await audit('charges.generate', 'charge', null, { after: { created: result.data.created } });
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error(mapFirebaseError(err).message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(btn);
}

/* ---------- Registrar pago (usa registerPayment en Cloud Functions) ---------- */
export async function openRegisterPaymentModal(sid, presetStudent = null) {
  const students = await listStudents(sid, 'ACTIVE');
  if (!students.length) { toast.error('No hay estudiantes activos.'); return; }

  let selectedStudent = presetStudent;
  let pendingCharges = [];

  const studentSel = selectInput('pay-student', students.map((s) => [s.id, `${s.lastName || ''}, ${s.firstName || ''}`]), presetStudent ? presetStudent.id : '', { placeholder: 'Buscar estudiante…' });
  const chargesBox = h('div', { class: 'form-field' },
    h('label', {}, 'Cargos pendientes'),
    h('div', { id: 'pay-charges', class: 'text-sm text-muted' }, 'Selecciona un estudiante.'),
  );
  const methodSel = selectInput('pay-method', PAYMENT_METHODS, 'EFECTIVO');
  const reference = textInput('pay-ref', { placeholder: 'No. de cheque/transferencia (opcional)' });
  const createInvoice = checkboxInput('pay-invoice', 'Emitir factura al aplicar el pago', true);
  const ncfType = selectInput('pay-ncf', NCF_TYPES, 'e32');
  const receiverName = textInput('pay-rname', { placeholder: 'Nombre del receptor (opcional)' });
  const receiverRnc = textInput('pay-rrnc', { placeholder: 'RNC del receptor (para e31)' });

  const totalBox = h('div', { class: 'alert alert-info' }, 'Total a aplicar: 0.00');

  studentSel.addEventListener('change', loadCharges);

  const form = h('form', {},
    field('Estudiante *', studentSel),
    chargesBox,
    field('Método de pago *', methodSel),
    field('Referencia', reference),
    h('div', { class: 'form-field' }, createInvoice),
    h('div', { class: 'form-row' },
      field('Tipo de comprobante (e-CF)', ncfType),
      field('RNC receptor', receiverRnc),
    ),
    field('Nombre del receptor', receiverName),
    totalBox,
  );

  const { close, body } = openModal({ title: 'Registrar pago', body: form, size: 'modal-lg', footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });

  async function loadCharges() {
    const studentId = studentSel.value;
    selectedStudent = students.find((s) => s.id === studentId) || null;
    pendingCharges = [];
    chargesBox.querySelector('#pay-charges').innerHTML = '';
    if (!studentId) return;
    const snap = await getDocs(query(
      collection(db, 'schools', sid, 'studentCharges'),
      where('studentId', '==', studentId),
      where('status', 'in', ['PENDING', 'PARTIAL']),
      orderBy('dueDate', 'asc'),
      limit(50),
    ));
    pendingCharges = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const box = chargesBox.querySelector('#pay-charges');
    if (!pendingCharges.length) {
      box.appendChild(h('p', { class: 'text-sm text-muted' }, 'Este estudiante no tiene cargos pendientes.'));
      return;
    }
    for (const charge of pendingCharges) {
      const balance = chargeBalance(charge);
      const input = h('input', {
        type: 'number', 'data-charge': charge.id,
        min: '0', max: String(balance), step: '0.01',
        placeholder: '0.00', value: '',
        style: 'max-width:140px;',
      });
      input.addEventListener('input', updateTotal);
      box.appendChild(h('div', { class: 'flex items-center justify-between gap-2', style: 'padding:6px 0;border-bottom:1px solid var(--color-border);' },
        h('div', {},
          h('div', { class: 'font-medium text-sm' }, charge.conceptName || 'Cargo'),
          h('div', { class: 'text-xs text-muted' }, `Saldo: ${formatCurrency(balance)} · Vence ${formatDate(charge.dueDate)}`),
        ),
        input,
      ));
    }
    updateTotal();
  }

  function updateTotal() {
    let total = 0;
    body.querySelectorAll('input[data-charge]').forEach((inp) => {
      const v = Number(inp.value || 0);
      if (v > 0) total += v;
    });
    totalBox.textContent = 'Total a aplicar: ' + formatCurrency(total);
  }

  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Registrar pago');
  btn.addEventListener('click', async () => {
    if (!studentSel.value) { toast.error('Selecciona un estudiante.'); return; }
    const allocations = [];
    body.querySelectorAll('input[data-charge]').forEach((inp) => {
      const amount = Number(inp.value || 0);
      if (amount > 0) allocations.push({ chargeId: inp.dataset.charge, amount });
    });
    if (!allocations.length) { toast.error('Escribe el monto a aplicar en al menos un cargo.'); return; }
    const total = allocations.reduce((a, x) => a + x.amount, 0);

    const reset = busyButton(btn, 'Procesando…');
    try {
      const fn = httpsCallable(functions, 'registerPayment');
      const result = await fn({
        studentId: studentSel.value,
        amount: total,
        method: methodSel.value,
        reference: reference.value.trim() || null,
        allocations,
        createInvoice: createInvoice.querySelector('input').checked,
        invoiceType: ncfType.value,
        receiver: {
          name: receiverName.value.trim() || null,
          rnc: receiverRnc.value.trim() || null,
        },
      });
      toast.success('Pago registrado correctamente.');
      await audit('payment.register', 'payment', null, { after: { amount: total, method: methodSel.value } });
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error(mapFirebaseError(err).message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(btn);
  if (presetStudent) await loadCharges();
}
