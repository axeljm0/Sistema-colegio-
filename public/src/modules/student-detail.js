/* Módulo: Expediente estudiantil — perfil, tutores, matrículas y cargos. */
import { where } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { schoolId, can } from '../core/session.js';
import { h } from '../core/dom.js';
import { openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput,
  statusBadge, alert, tabs, setActiveTab, confirmDialog,
} from '../components/ui.js';
import {
  studentsRepo, guardiansRepo, enrollmentsRepo, chargesRepo,
  listGrades, listSections, listYears, getActiveYear, feeConceptsRepo, listSubjects,
} from '../services/academic.service.js';
import { audit } from '../services/schools.service.js';
import { formatCurrency, formatDate, inputToDate, toJsDate, isOverdue, chargeBalance } from '../utils/format.js';
import { RELATIONSHIPS } from '../core/constants.js';
import { openStudentForm } from './students.js';

export const title = 'Expediente estudiantil';
export const perm = 'students:read';

export async function render(container, params) {
  const sid = schoolId();
  let student;
  try {
    student = await studentsRepo.get(sid, params.id);
  } catch (err) {
    container.appendChild(alert('danger', 'Error al cargar el estudiante: ' + err.message));
    return;
  }
  if (!student) {
    container.appendChild(emptyBlock('El estudiante no existe o fue eliminado.', '🎓'));
    return;
  }

  container.appendChild(h('div', { class: 'page-header' },
    h('div', {},
      h('a', { href: '#/students', class: 'text-sm' }, '← Estudiantes'),
      h('h1', {}, `${student.firstName || ''} ${student.lastName || ''}`),
      h('p', { class: 'page-sub' }, `Expediente · Registrado el ${formatDate(student.createdAt)}`),
    ),
    h('div', { class: 'page-actions' },
      can('students:update') ? h('button', { class: 'btn btn-secondary', onclick: () => openStudentForm(sid, student) }, 'Editar datos') : null,
      can('guardians:create') ? h('button', { class: 'btn btn-primary', onclick: () => openGuardianForm(sid, student) }, '+ Tutor') : null,
    ),
  ));

  const infoCard = h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Datos personales'), statusBadge(student.status)),
    h('div', { class: 'card-body' },
      h('div', { class: 'grid-3' },
        h('div', {}, h('div', { class: 'stat-label' }, 'Fecha de nacimiento'), h('div', { class: 'font-medium' }, formatDate(student.birthDate))),
        h('div', {}, h('div', { class: 'stat-label' }, 'Género'), h('div', { class: 'font-medium' }, student.gender === 'M' ? 'Masculino' : student.gender === 'F' ? 'Femenino' : '—')),
        h('div', {}, h('div', { class: 'stat-label' }, 'Cédula / Acta'), h('div', { class: 'font-medium' }, student.nationalId || '—')),
      ),
    ),
  );
  container.appendChild(infoCard);

  const tabBar = tabs([
    { id: 'guardians', label: 'Tutores', active: true },
    { id: 'enrollments', label: 'Matrículas' },
    { id: 'charges', label: 'Cargos y pagos' },
  ], (id) => {
    setActiveTab(tabBar, id);
    loadTab(id);
  });
  container.appendChild(h('div', { class: 'mt-6' }, tabBar));
  const tabContent = h('div', {});
  container.appendChild(tabContent);

  async function loadTab(id) {
    tabContent.innerHTML = '';
    tabContent.appendChild(h('div', { class: 'loading-block' }, h('div', { class: 'spinner' })));
    try {
      if (id === 'guardians') await renderGuardians();
      else if (id === 'enrollments') await renderEnrollments();
      else await renderCharges();
    } catch (err) {
      tabContent.innerHTML = '';
      tabContent.appendChild(alert('danger', 'Error: ' + err.message));
    }
  }

  async function renderGuardians() {
    const list = student.guardianIds && student.guardianIds.length
      ? await Promise.all(student.guardianIds.map((gid) => guardiansRepo.get(sid, gid)))
      : [];
    const rows = list.filter(Boolean);
    tabContent.innerHTML = '';
    tabContent.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' }, h('h3', {}, `Padres y tutores (${rows.length})`)),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Nombre', render: (g) => `${g.firstName || ''} ${g.lastName || ''}` },
          { label: 'Relación', render: (g) => RELATIONSHIPS.find(([k]) => k === g.relationship)?.[1] || g.relationship || '—' },
          { label: 'Teléfono', render: (g) => g.phone || '—' },
          { label: 'Correo', render: (g) => g.email || '—' },
          {
            label: 'Acciones', class: 'actions-cell',
            render: (g) => can('guardians:update')
              ? h('div', { class: 'actions-cell' },
                  h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openGuardianForm(sid, student, g) }, 'Editar'),
                  h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
                    const ok = await confirmDialog({ title: 'Quitar tutor', message: `¿Quitar a ${g.firstName} del expediente?`, okLabel: 'Quitar', danger: true });
                    if (!ok) return;
                    const remaining = (student.guardianIds || []).filter((x) => x !== g.id);
                    await studentsRepo.update(sid, student.id, { guardianIds: remaining });
                    await audit('guardian.detach', 'guardian', g.id, { after: { studentId: student.id } });
                    toast.success('Tutor desvinculado.');
                    render(container, { id: student.id });
                  } }, 'Quitar'),
                )
              : '',
          },
        ],
        rows,
        empty: emptyBlock('Sin tutores registrados. Agrega al menos uno.', '👨‍👧'),
      })),
    ));
  }

  async function renderEnrollments() {
    const [enrollments, years, grades, sections] = await Promise.all([
      enrollmentsRepo.list(sid, { filters: [where('studentId', student.id)], orderBy: 'enrollmentDate', orderDir: 'desc' }),
      listYears(sid), listGrades(sid), listSections(sid),
    ]);
    const label = (list, id, field = 'name') => { const r = list.find((x) => x.id === id); return r ? r[field] || r.name : '—'; };
    tabContent.innerHTML = '';
    tabContent.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-header' },
        h('h3', {}, `Matrículas (${enrollments.length})`),
        can('enrollments:create') ? h('button', { class: 'btn btn-primary btn-sm', onclick: () => openEnrollmentForm(sid, student) }, '+ Matricular') : null,
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Año escolar', render: (e) => label(years, e.academicYearId) },
          { label: 'Grado', render: (e) => label(grades, e.gradeId) },
          { label: 'Sección', render: (e) => label(sections, e.sectionId) },
          { label: 'Fecha', render: (e) => formatDate(e.enrollmentDate) },
          { label: 'Estado', render: (e) => statusBadge(e.status) },
        ],
        rows: enrollments,
        empty: emptyBlock('Sin matrículas registradas.', '🏫'),
      })),
    ));
  }

  async function renderCharges() {
    const charges = await chargesRepo.list(sid, {
      filters: [where('studentId', student.id)],
      orderBy: 'dueDate', orderDir: 'asc', max: 100,
    });
    const balance = charges.reduce((acc, c) => acc + chargeBalance(c), 0);
    tabContent.innerHTML = '';
    tabContent.appendChild(h('div', { class: 'grid-2' },
      h('div', { class: 'card' },
        h('div', { class: 'card-header' }, h('h3', {}, 'Balance pendiente')),
        h('div', { class: 'card-body' },
          h('div', { class: 'stat-value' }, formatCurrency(balance)),
          h('p', { class: 'text-sm text-muted' }, `${charges.filter((c) => c.status === 'PAID').length} cargos pagados · ${charges.filter((c) => c.status !== 'PAID').length} abiertos`),
        ),
      ),
    ));
    tabContent.appendChild(h('div', { class: 'card mt-4' },
      h('div', { class: 'card-header' },
        h('h3', {}, `Cargos (${charges.length})`),
        can('finance:manage') ? h('button', { class: 'btn btn-primary btn-sm', onclick: () => openChargeForm(sid, student) }, '+ Cargo') : null,
      ),
      h('div', { class: 'card-body flush' }, dataTable({
        columns: [
          { label: 'Concepto', render: (c) => c.conceptName || '—' },
          { label: 'Monto', class: 'num', render: (c) => formatCurrency(c.amount) },
          { label: 'Pagado', class: 'num', render: (c) => formatCurrency(c.paidAmount || 0) },
          { label: 'Saldo', class: 'num', render: (c) => formatCurrency(chargeBalance(c)) },
          { label: 'Vence', render: (c) => isOverdue(c) ? h('span', { class: 'badge badge-danger' }, formatDate(c.dueDate)) : formatDate(c.dueDate) },
          { label: 'Estado', render: (c) => statusBadge(c.status) },
        ],
        rows: charges,
        empty: emptyBlock('Sin cargos para este estudiante.', '🧾'),
      })),
    ));
  }

  await loadTab('guardians');
}

/* ---------- Formularios auxiliares ---------- */

export function openGuardianForm(sid, student, existing = null) {
  const isEdit = !!existing;
  const firstName = textInput('g-first', { value: existing ? existing.firstName : '', required: true });
  const lastName = textInput('g-last', { value: existing ? existing.lastName : '', required: true });
  const relationship = selectInput('g-rel', RELATIONSHIPS, existing ? existing.relationship : '', { placeholder: 'Seleccionar…' });
  const phone = textInput('g-phone', { value: existing ? existing.phone || '' : '', type: 'tel' });
  const email = textInput('g-email', { value: existing ? existing.email || '' : '', type: 'email' });
  const nationalId = textInput('g-id', { value: existing ? existing.nationalId || '' : '' });

  const form = h('form', {},
    h('div', { class: 'form-row' },
      field('Nombres *', firstName),
      field('Apellidos *', lastName),
    ),
    h('div', { class: 'form-row' },
      field('Relación', relationship),
      field('Teléfono', phone),
    ),
    h('div', { class: 'form-row' },
      field('Correo', email),
      field('Cédula', nationalId),
    ),
  );

  const { close, body } = openModal({
    title: isEdit ? 'Editar tutor' : 'Nuevo tutor',
    body: form,
    footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')],
  });

  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, isEdit ? 'Guardar' : 'Agregar tutor');
  saveBtn.addEventListener('click', async () => {
    const data = {
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      relationship: relationship.value || null,
      phone: phone.value.trim() || null,
      email: email.value.trim() || null,
      nationalId: nationalId.value.trim() || null,
    };
    if (!data.firstName || !data.lastName) { toast.error('Nombres y apellidos son obligatorios.'); return; }
    const reset = busyButton(saveBtn, 'Guardando…');
    try {
      if (isEdit) {
        await guardiansRepo.update(sid, existing.id, data);
        await audit('guardian.update', 'guardian', existing.id);
      } else {
        const gid = await guardiansRepo.add(sid, data);
        const ids = [...(student.guardianIds || []), gid];
        await studentsRepo.update(sid, student.id, { guardianIds: ids });
        await audit('guardian.create', 'guardian', gid, { after: { studentId: student.id } });
      }
      toast.success('Tutor guardado.');
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error('No se pudo guardar: ' + err.message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}

async function openEnrollmentForm(sid, student) {
  const [years, grades, sections, activeYear] = await Promise.all([
    listYears(sid), listGrades(sid), listSections(sid), getActiveYear(sid),
  ]);
  if (!grades.length) { toast.error('Primero configura los grados en "Estructura académica".'); return; }

  const yearSel = selectInput('e-year', years.map((y) => [y.id, `${y.name}${y.status === 'ACTIVE' ? ' · Activo' : ''}`]), activeYear ? activeYear.id : '');
  const gradeSel = selectInput('e-grade', grades.map((g) => [g.id, g.name]), '');
  const sectionSel = selectInput('e-section', [], '', { placeholder: 'Selecciona un grado primero…' });
  const dateInput = h('input', { type: 'date', id: 'e-date', value: new Date().toISOString().slice(0, 10) });
  const statusSel = selectInput('e-status', [['ENROLLED', 'Matriculado'], ['WITHDRAWN', 'Retirado'], ['PROMOTED', 'Promovido']], 'ENROLLED');

  gradeSel.addEventListener('change', () => {
    const gradeSections = sections.filter((s) => s.gradeId === gradeSel.value);
    sectionSel.innerHTML = '';
    sectionSel.appendChild(new Option('Seleccionar sección…', ''));
    gradeSections.forEach((s) => sectionSel.appendChild(new Option(`${s.name} (cap. ${s.capacity || '—'})`, s.id)));
    if (!gradeSections.length) sectionSel.appendChild(new Option('Sin secciones para este grado', ''));
  });
  if (gradeSel.value) gradeSel.dispatchEvent(new Event('change'));

  const form = h('form', {},
    field('Año escolar', yearSel),
    h('div', { class: 'form-row' }, field('Grado *', gradeSel), field('Sección *', sectionSel)),
    h('div', { class: 'form-row' }, field('Fecha de matrícula', dateInput), field('Estado', statusSel)),
  );

  const { close, body } = openModal({ title: 'Nueva matrícula', body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Matricular');
  saveBtn.addEventListener('click', async () => {
    if (!yearSel.value || !gradeSel.value || !sectionSel.value) { toast.error('Selecciona año, grado y sección.'); return; }
    const grade = grades.find((g) => g.id === gradeSel.value);
    const section = sections.find((s) => s.id === sectionSel.value);
    const data = {
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      academicYearId: yearSel.value,
      gradeId: gradeSel.value,
      gradeName: grade ? grade.name : null,
      sectionId: sectionSel.value,
      sectionName: section ? section.name : null,
      status: statusSel.value,
      enrollmentDate: inputToDate(dateInput.value) || new Date(),
    };
    const reset = busyButton(saveBtn, 'Matriculando…');
    try {
      await enrollmentsRepo.add(sid, data);
      await audit('enrollment.create', 'enrollment', null, { after: { studentId: student.id, gradeId: gradeSel.value } });
      toast.success('Matrícula registrada.');
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error('No se pudo matricular: ' + err.message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}

export async function openChargeForm(sid, student) {
  const concepts = await feeConceptsRepo.list(sid, { orderBy: 'name', orderDir: 'asc' });
  if (!concepts.length) { toast.error('Primero crea conceptos de cobro en "Finanzas".'); return; }
  const conceptSel = selectInput('c-concept', concepts.map((c) => [c.id, `${c.name} · ${formatCurrency(c.amount)}`]), '');
  const amountInput = h('input', { type: 'number', id: 'c-amount', min: '0', step: '0.01', placeholder: '0.00' });
  const dueInput = h('input', { type: 'date', id: 'c-due' });
  conceptSel.addEventListener('change', () => {
    const c = concepts.find((x) => x.id === conceptSel.value);
    if (c && !amountInput.value) amountInput.value = c.amount;
  });
  const form = h('form', {},
    field('Concepto de cobro *', conceptSel),
    h('div', { class: 'form-row' },
      field('Monto (DOP) *', amountInput, 'Se precarga con el valor del concepto; puedes ajustarlo.'),
      field('Fecha de vencimiento *', dueInput),
    ),
  );
  const { close, body } = openModal({ title: `Nuevo cargo · ${student.firstName} ${student.lastName}`, body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Crear cargo');
  saveBtn.addEventListener('click', async () => {
    const concept = concepts.find((c) => c.id === conceptSel.value);
    const amount = Number(amountInput.value);
    if (!concept || !amount || amount <= 0 || !dueInput.value) { toast.error('Completa concepto, monto y vencimiento.'); return; }
    const data = {
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      feeConceptId: concept.id,
      conceptName: concept.name,
      amount,
      paidAmount: 0,
      status: 'PENDING',
      dueDate: inputToDate(dueInput.value),
    };
    const reset = busyButton(saveBtn, 'Creando…');
    try {
      await chargesRepo.add(sid, data);
      await audit('charge.create', 'charge', null, { after: { studentId: student.id, amount } });
      toast.success('Cargo creado.');
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error('No se pudo crear el cargo: ' + err.message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}
