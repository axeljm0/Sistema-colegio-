/* Módulo: Estructura académica — años, grados, secciones, asignaturas y docentes. */
import { schoolId, can } from '../core/session.js';
import { h } from '../core/dom.js';
import { openModal, confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput,
  statusBadge, alert, tabs, setActiveTab,
} from '../components/ui.js';
import {
  yearsRepo, gradesRepo, sectionsRepo, subjectsRepo, teachersRepo,
  listYears, listGrades, listSections, listSubjects, listTeachers,
} from '../services/academic.service.js';
import { audit } from '../services/schools.service.js';
import { formatDate, inputToDate, toJsDate } from '../utils/format.js';
import { LEVELS } from '../core/constants.js';

export const title = 'Estructura académica';
export const perm = 'academic:read';

const TAB_LIST = [
  ['years', 'Años escolares'],
  ['grades', 'Grados'],
  ['sections', 'Secciones'],
  ['subjects', 'Asignaturas'],
  ['teachers', 'Profesores'],
];

export async function render(container, params, query) {
  const sid = schoolId();
  const canManage = can('academic:manage');
  const activeTab = TAB_LIST.some(([id]) => id === query.tab) ? query.tab : 'years';

  container.appendChild(pageHeader(
    'Estructura académica',
    'Años escolares, grados, secciones, asignaturas y profesores',
    canManage ? h('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: () => openFormFor(activeTab, sid),
    }, '+ Agregar') : null,
  ));

  const tabBar = tabs(TAB_LIST.map(([id, label]) => ({ id, label, active: id === activeTab })), (id) => {
    location.hash = '#/academic?tab=' + id;
  });
  container.appendChild(tabBar);

  const content = h('div', {});
  container.appendChild(content);

  await loadTab(activeTab, sid, content, canManage);

  async function loadTab(tab, school, target, manage) {
    target.innerHTML = '';
    target.appendChild(h('div', { class: 'loading-block' }, h('div', { class: 'spinner' })));
    try {
      if (tab === 'years') await tabYears(school, target, manage);
      else if (tab === 'grades') await tabGrades(school, target, manage);
      else if (tab === 'sections') await tabSections(school, target, manage);
      else if (tab === 'subjects') await tabSubjects(school, target, manage);
      else await tabTeachers(school, target, manage);
    } catch (err) {
      target.innerHTML = '';
      target.appendChild(alert('danger', 'Error al cargar: ' + err.message));
    }
  }
}

function crudActions(manage, row, onEdit, onDelete) {
  if (!manage) return '';
  return h('div', { class: 'actions-cell' },
    h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { e.stopPropagation(); onEdit(row); } }, 'Editar'),
    h('button', { class: 'btn btn-ghost btn-sm', onclick: async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog({ title: 'Eliminar', message: `¿Eliminar "${row.name}"? Esta acción no se puede deshacer.`, okLabel: 'Eliminar', danger: true });
      if (!ok) return;
      try {
        await onDelete(row);
        toast.success('Eliminado.');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } catch (err) {
        toast.error('No se pudo eliminar: ' + err.message);
      }
    } }, 'Eliminar'),
  );
}

/* ---------- Tabs ---------- */

async function tabYears(sid, target, manage) {
  const years = await listYears(sid);
  target.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, `Años escolares (${years.length})`)),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Nombre', render: (y) => y.name },
        { label: 'Inicio', render: (y) => formatDate(y.startDate) },
        { label: 'Fin', render: (y) => formatDate(y.endDate) },
        { label: 'Estado', render: (y) => statusBadge(y.status) },
        {
          label: 'Acciones', class: 'actions-cell',
          render: (y) => manage
            ? h('div', { class: 'actions-cell' },
                h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openYearForm(sid, y) }, 'Editar'),
                y.status !== 'ACTIVE' ? h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
                  const ok = await confirmDialog({ title: 'Activar año escolar', message: `¿Establecer ${y.name} como año escolar activo?`, okLabel: 'Activar' });
                  if (!ok) return;
                  try {
                    for (const other of years.filter((x) => x.status === 'ACTIVE')) {
                      await yearsRepo.update(sid, other.id, { status: 'CLOSED' });
                    }
                    await yearsRepo.update(sid, y.id, { status: 'ACTIVE' });
                    await audit('academic.year.activate', 'academicYear', y.id, { after: { name: y.name } });
                    toast.success('Año escolar activado.');
                    window.dispatchEvent(new HashChangeEvent('hashchange'));
                  } catch (err) { toast.error(err.message); }
                } }, 'Activar') : null,
              )
            : '',
        },
      ],
      rows: years,
      empty: emptyBlock('Crea el primer año escolar (ej. "2026-2027").', '📅'),
    })),
  ));
}

async function tabGrades(sid, target, manage) {
  const grades = await listGrades(sid);
  target.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, `Grados (${grades.length})`)),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Grado', render: (g) => g.name },
        { label: 'Nivel', render: (g) => LEVELS.find(([k]) => k === g.level)?.[1] || g.level || '—' },
        { label: 'Orden', render: (g) => g.order ?? '—' },
        { label: 'Acciones', class: 'actions-cell', render: (g) => crudActions(manage, g, (r) => openGradeForm(sid, r), async (r) => { await gradesRepo.remove(sid, r.id); }) },
      ],
      rows: grades,
      empty: emptyBlock('Crea los grados del colegio (ej. "1ro de Primaria").', '🏫'),
    })),
  ));
}

async function tabSections(sid, target, manage) {
  const [sections, grades, years] = await Promise.all([listSections(sid), listGrades(sid), listYears(sid)]);
  const gradeName = (id) => (grades.find((g) => g.id === id) || {}).name || '—';
  const yearName = (id) => (years.find((y) => y.id === id) || {}).name || '—';
  target.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, `Secciones (${sections.length})`)),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Sección', render: (s) => s.name },
        { label: 'Grado', render: (s) => gradeName(s.gradeId) },
        { label: 'Año', render: (s) => yearName(s.academicYearId) },
        { label: 'Capacidad', render: (s) => s.capacity ?? '—' },
        { label: 'Acciones', class: 'actions-cell', render: (s) => crudActions(manage, s, (r) => openSectionForm(sid, r), async (r) => { await sectionsRepo.remove(sid, r.id); }) },
      ],
      rows: sections,
      empty: emptyBlock('Crea secciones por grado (ej. "A", "B").', '🪑'),
    })),
  ));
}

async function tabSubjects(sid, target, manage) {
  const [subjects, grades] = await Promise.all([listSubjects(sid), listGrades(sid)]);
  const gradeName = (id) => (grades.find((g) => g.id === id) || {}).name || '—';
  target.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, `Asignaturas (${subjects.length})`)),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Asignatura', render: (s) => s.name },
        { label: 'Código', render: (s) => s.code || '—' },
        { label: 'Grado', render: (s) => gradeName(s.gradeId) },
        { label: 'Acciones', class: 'actions-cell', render: (s) => crudActions(manage, s, (r) => openSubjectForm(sid, r), async (r) => { await subjectsRepo.remove(sid, r.id); }) },
      ],
      rows: subjects,
      empty: emptyBlock('Crea las asignaturas por grado.', '📚'),
    })),
  ));
}

async function tabTeachers(sid, target, manage) {
  const teachers = await listTeachers(sid);
  target.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, `Profesores (${teachers.length})`)),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Profesor', render: (t) => `${t.lastName || ''}, ${t.firstName || ''}` },
        { label: 'Correo', render: (t) => t.email || '—' },
        { label: 'Teléfono', render: (t) => t.phone || '—' },
        { label: 'Estado', render: (t) => statusBadge(t.status) },
        { label: 'Acciones', class: 'actions-cell', render: (t) => crudActions(manage, t, (r) => openTeacherForm(sid, r), async (r) => { await teachersRepo.remove(sid, r.id); }) },
      ],
      rows: teachers,
      empty: emptyBlock('Registra a los docentes del plantel.', '👩‍🏫'),
    })),
  ));
}

/* ---------- Formularios ---------- */

function openFormFor(tab, sid) {
  const map = { years: openYearForm, grades: openGradeForm, sections: openSectionForm, subjects: openSubjectForm, teachers: openTeacherForm };
  const fn = map[tab];
  if (fn) fn(sid);
}

function openYearForm(sid, existing = null) {
  const name = textInput('y-name', { value: existing ? existing.name : '', placeholder: '2026-2027' });
  const start = h('input', { type: 'date', id: 'y-start', value: toInput(existing ? existing.startDate : null) });
  const end = h('input', { type: 'date', id: 'y-end', value: toInput(existing ? existing.endDate : null) });
  const status = selectInput('y-status', [['ACTIVE', 'Activo'], ['PLANNED', 'Planificado'], ['CLOSED', 'Cerrado']], existing ? existing.status : 'PLANNED');
  const form = h('form', {},
    field('Nombre *', name),
    h('div', { class: 'form-row' }, field('Inicio', start), field('Fin', end)),
    field('Estado', status),
  );
  openCrudModal({
    sid, title: existing ? 'Editar año escolar' : 'Nuevo año escolar', form, repo: yearsRepo,
    id: existing ? existing.id : null,
    build: () => ({
      name: name.value.trim(),
      startDate: inputToDate(start.value),
      endDate: inputToDate(end.value),
      status: status.value,
    }),
  });
}

function openGradeForm(sid, existing = null) {
  const name = textInput('gr-name', { value: existing ? existing.name : '', placeholder: '1ro de Primaria' });
  const level = selectInput('gr-level', LEVELS, existing ? existing.level : '', { placeholder: 'Seleccionar…' });
  const order = h('input', { type: 'number', id: 'gr-order', value: existing ? existing.order ?? '' : '', min: '1' });
  const form = h('form', {},
    h('div', { class: 'form-row' }, field('Nombre *', name), field('Orden', order)),
    field('Nivel *', level),
  );
  openCrudModal({
    sid, title: existing ? 'Editar grado' : 'Nuevo grado', form, repo: gradesRepo,
    id: existing ? existing.id : null,
    build: () => ({
      name: name.value.trim(),
      level: level.value || null,
      order: order.value ? Number(order.value) : null,
    }),
    validate: (data) => !data.name || !data.level ? 'Nombre y nivel son obligatorios.' : null,
  });
}

async function openSectionForm(sid, existing = null) {
  const [grades, years] = await Promise.all([listGrades(sid), listYears(sid)]);
  if (!grades.length) { toast.error('Primero crea grados.'); return; }
  const name = textInput('s-name', { value: existing ? existing.name : '', placeholder: 'A' });
  const gradeSel = selectInput('s-grade', grades.map((g) => [g.id, g.name]), existing ? existing.gradeId : '', { placeholder: 'Seleccionar…' });
  const yearSel = selectInput('s-year', years.map((y) => [y.id, y.name]), existing ? existing.academicYearId : '', { placeholder: 'Seleccionar…' });
  const capacity = h('input', { type: 'number', id: 's-cap', value: existing ? existing.capacity ?? '' : '', min: '1', placeholder: '30' });
  const form = h('form', {},
    h('div', { class: 'form-row' }, field('Nombre *', name), field('Capacidad', capacity)),
    h('div', { class: 'form-row' }, field('Grado *', gradeSel), field('Año escolar', yearSel)),
  );
  openCrudModal({
    sid, title: existing ? 'Editar sección' : 'Nueva sección', form, repo: sectionsRepo,
    id: existing ? existing.id : null,
    build: () => {
      const grade = grades.find((g) => g.id === gradeSel.value);
      return {
        name: name.value.trim().toUpperCase(),
        gradeId: gradeSel.value || null,
        gradeName: grade ? grade.name : null,
        academicYearId: yearSel.value || null,
        capacity: capacity.value ? Number(capacity.value) : null,
      };
    },
    validate: (data) => !data.name || !data.gradeId ? 'Nombre y grado son obligatorios.' : null,
  });
}

async function openSubjectForm(sid, existing = null) {
  const grades = await listGrades(sid);
  const name = textInput('sb-name', { value: existing ? existing.name : '', placeholder: 'Matemáticas' });
  const code = textInput('sb-code', { value: existing ? existing.code || '' : '', placeholder: 'MAT-101' });
  const gradeSel = selectInput('sb-grade', grades.map((g) => [g.id, g.name]), existing ? existing.gradeId : '', { placeholder: 'Seleccionar…' });
  const form = h('form', {},
    h('div', { class: 'form-row' }, field('Nombre *', name), field('Código', code)),
    field('Grado *', gradeSel),
  );
  openCrudModal({
    sid, title: existing ? 'Editar asignatura' : 'Nueva asignatura', form, repo: subjectsRepo,
    id: existing ? existing.id : null,
    build: () => {
      const grade = grades.find((g) => g.id === gradeSel.value);
      return { name: name.value.trim(), code: code.value.trim() || null, gradeId: gradeSel.value || null, gradeName: grade ? grade.name : null };
    },
    validate: (data) => !data.name || !data.gradeId ? 'Nombre y grado son obligatorios.' : null,
  });
}

function openTeacherForm(sid, existing = null) {
  const firstName = textInput('t-first', { value: existing ? existing.firstName : '' });
  const lastName = textInput('t-last', { value: existing ? existing.lastName : '' });
  const email = textInput('t-email', { value: existing ? existing.email || '' : '', type: 'email' });
  const phone = textInput('t-phone', { value: existing ? existing.phone || '' : '', type: 'tel' });
  const status = selectInput('t-status', [['ACTIVE', 'Activo'], ['INACTIVE', 'Inactivo']], existing ? existing.status : 'ACTIVE');
  const form = h('form', {},
    h('div', { class: 'form-row' }, field('Nombres *', firstName), field('Apellidos *', lastName)),
    h('div', { class: 'form-row' }, field('Correo', email), field('Teléfono', phone)),
    field('Estado', status),
  );
  openCrudModal({
    sid, title: existing ? 'Editar profesor' : 'Nuevo profesor', form, repo: teachersRepo,
    id: existing ? existing.id : null,
    build: () => ({
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      email: email.value.trim() || null,
      phone: phone.value.trim() || null,
      status: status.value,
    }),
    validate: (data) => !data.firstName || !data.lastName ? 'Nombres y apellidos son obligatorios.' : null,
  });
}

function openCrudModal({ sid, title, form, repo, id, build, validate }) {
  const { close, body } = openModal({ title, body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, id ? 'Guardar cambios' : 'Agregar');
  saveBtn.addEventListener('click', async () => {
    const data = build();
    const error = validate ? validate(data) : (!data.name ? 'El nombre es obligatorio.' : null);
    if (error) { toast.error(error); return; }
    const reset = busyButton(saveBtn, 'Guardando…');
    try {
      if (id) {
        await repo.update(sid, id, data);
        await audit('academic.update', 'record', id, { after: { name: data.name } });
      } else {
        await repo.add(sid, data);
        await audit('academic.create', 'record', null, { after: { name: data.name } });
      }
      toast.success('Guardado.');
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error('No se pudo guardar: ' + err.message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}

function toInput(value) {
  const d = toJsDate(value);
  if (!d) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
