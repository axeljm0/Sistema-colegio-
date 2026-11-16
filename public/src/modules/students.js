/* Módulo: Estudiantes — listado, registro y edición. */
import { schoolId, can } from '../core/session.js';
import { h, clear } from '../core/dom.js';
import { openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput, statusBadge, alert,
} from '../components/ui.js';
import { listStudents, studentsRepo } from '../services/academic.service.js';
import { audit } from '../services/schools.service.js';
import { formatDate, inputToDate } from '../utils/format.js';
import { requireFields } from '../utils/validators.js';
import { GENDERS } from '../core/constants.js';

export const title = 'Estudiantes';
export const perm = 'students:read';

export async function render(container) {
  const sid = schoolId();
  container.appendChild(pageHeader(
    'Estudiantes',
    'Expedientes estudiantiles de la institución',
    can('students:create') ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openStudentForm(sid) }, '+ Nuevo estudiante') : null,
  ));

  const filtersBar = h('div', { class: 'filters-bar' });
  const searchInput = textInput('student-search', { placeholder: 'Buscar por nombre…', type: 'search' });
  searchInput.parentElement = null;
  filtersBar.appendChild(h('div', { class: 'form-field grow' }, searchInput));
  const statusSelect = selectInput('student-status', [['', 'Todos los estados'], ['ACTIVE', 'Activos'], ['INACTIVE', 'Inactivos'], ['GRADUATED', 'Graduados'], ['TRANSFERRED', 'Trasladados']], '');
  filtersBar.appendChild(h('div', { class: 'form-field' }, statusSelect));
  container.appendChild(filtersBar);

  const tableWrap = h('div', {}, h('div', { class: 'loading-block' }, h('div', { class: 'spinner spinner-lg' })));
  container.appendChild(tableWrap);

  let allStudents = [];

  async function load() {
    tableWrap.innerHTML = '';
    tableWrap.appendChild(h('div', { class: 'loading-block' }, h('div', { class: 'spinner spinner-lg' })));
    try {
      allStudents = await listStudents(sid, statusSelect.value || null);
    } catch (err) {
      tableWrap.innerHTML = '';
      tableWrap.appendChild(alert('danger', 'Error al cargar estudiantes: ' + err.message));
      return;
    }
    renderTable();
  }

  function renderTable() {
    const term = searchInput.value.trim().toLowerCase();
    const rows = allStudents.filter((s) => {
      if (!term) return true;
      const full = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
      return full.includes(term);
    });
    tableWrap.innerHTML = '';
    tableWrap.appendChild(dataTable({
      columns: [
        { label: 'Estudiante', render: (s) => h('button', { class: 'row-link', onclick: () => { location.hash = `#/students/${s.id}`; } }, `${s.lastName || ''}, ${s.firstName || ''}`) },
        { label: 'Cédula / Acta', render: (s) => s.nationalId || '—' },
        { label: 'Fecha nac.', render: (s) => formatDate(s.birthDate) },
        { label: 'Estado', render: (s) => statusBadge(s.status) },
        {
          label: 'Acciones', class: 'actions-cell',
          render: (s) => can('students:update') ? h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openStudentForm(sid, s) }, 'Editar') : '',
        },
      ],
      rows,
      empty: emptyBlock(allStudents.length ? 'Sin resultados para tu búsqueda.' : 'Aún no hay estudiantes registrados.', '🎓'),
    }));
  }

  searchInput.addEventListener('input', renderTable);
  statusSelect.addEventListener('change', load);
  await load();
}

export function openStudentForm(sid, existing = null) {
  const isEdit = !!existing;
  const firstName = textInput('st-first', { value: existing ? existing.firstName : '', required: true });
  firstName.id = 'st-first';
  const lastName = textInput('st-last', { value: existing ? existing.lastName : '', required: true });
  lastName.id = 'st-last';
  const birthDate = h('input', { type: 'date', id: 'st-birth', value: toInputDate(existing && existing.birthDate) });
  const gender = selectInput('st-gender', GENDERS, existing ? existing.gender : '', { placeholder: 'Seleccionar…' });
  const nationalId = textInput('st-id', { value: existing ? existing.nationalId || '' : '' });
  const status = selectInput('st-status', [['ACTIVE', 'Activo'], ['INACTIVE', 'Inactivo'], ['GRADUATED', 'Graduado'], ['TRANSFERRED', 'Trasladado']], existing ? existing.status : 'ACTIVE');

  const form = h('form', { novalidate: true },
    h('div', { class: 'form-row' },
      field('Nombres *', firstName),
      field('Apellidos *', lastName),
    ),
    h('div', { class: 'form-row' },
      field('Fecha de nacimiento', birthDate),
      field('Género', gender),
    ),
    h('div', { class: 'form-row' },
      field('Cédula / No. de acta', nationalId, 'Documento de identidad del estudiante (dato protegido).'),
      field('Estado', status),
    ),
  );

  const { close, body } = openModal({
    title: isEdit ? 'Editar estudiante' : 'Nuevo estudiante',
    body: form,
    footer: [
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar'),
    ],
  });

  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, isEdit ? 'Guardar cambios' : 'Registrar estudiante');
  saveBtn.addEventListener('click', async () => {
    const data = {
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      birthDate: birthDate.value ? inputToDate(birthDate.value) : null,
      gender: gender.value || null,
      nationalId: nationalId.value.trim() || null,
      status: status.value,
    };
    const missing = requireFields(data, { firstName: 'Nombres', lastName: 'Apellidos' });
    if (missing.length) { toast.error('Campos obligatorios: ' + missing.join(', ')); return; }
    const reset = busyButton(saveBtn, 'Guardando…');
    try {
      if (isEdit) {
        await studentsRepo.update(sid, existing.id, data);
        await audit('student.update', 'student', existing.id, { after: data });
        toast.success('Estudiante actualizado.');
      } else {
        data.guardianIds = [];
        await studentsRepo.add(sid, data);
        await audit('student.create', 'student', null, { after: data });
        toast.success('Estudiante registrado.');
      }
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error('No se pudo guardar: ' + err.message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(saveBtn);
}

function toInputDate(value) {
  if (!value) return '';
  const d = value.toDate ? value.toDate() : (value.seconds ? new Date(value.seconds * 1000) : null);
  if (!d) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
