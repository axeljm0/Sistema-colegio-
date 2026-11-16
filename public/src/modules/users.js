/* Módulo: Usuarios — invitación (backend), roles y estado de cuentas. */
import { schoolId, can, isSuperAdmin, currentUser } from '../core/session.js';
import { h } from '../core/dom.js';
import { openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput,
  statusBadge, alert, confirmDialog,
} from '../components/ui.js';
import { listUsers, listSystemRoles, inviteUser, setUserStatus, sendActivationLink } from '../services/users.service.js';
import { audit } from '../services/schools.service.js';
import { formatDateTime } from '../utils/format.js';
import { isEmail } from '../utils/validators.js';
import { mapFirebaseError } from '../core/errors.js';

export const title = 'Usuarios';
export const perm = 'users:read';

export async function render(container) {
  const sid = schoolId();
  container.appendChild(pageHeader(
    'Usuarios',
    'Cuentas del personal de la institución (asignación de roles vía backend)',
    can('users:create') ? h('button', { class: 'btn btn-primary', onclick: () => openInviteModal() }, '+ Invitar usuario') : null,
  ));

  const tableWrap = h('div', {}, h('div', { class: 'loading-block' }, h('div', { class: 'spinner spinner-lg' })));
  container.appendChild(tableWrap);

  let users = [];
  try {
    users = await listUsers(sid);
  } catch (err) {
    tableWrap.innerHTML = '';
    tableWrap.appendChild(alert('danger', 'Error al cargar usuarios: ' + err.message));
    return;
  }

  const rows = users.filter((u) => isSuperAdmin() || u.schoolId === sid);
  const roleNames = {
    SUPER_ADMIN: 'Superadministrador', SCHOOL_ADMIN: 'Administrador', DIRECTOR: 'Director',
    SECRETARY: 'Secretaría', ACCOUNTANT: 'Contabilidad', TEACHER: 'Docente', GUARDIAN: 'Tutor', STUDENT: 'Estudiante',
  };

  tableWrap.innerHTML = '';
  tableWrap.appendChild(dataTable({
    columns: [
      { label: 'Usuario', render: (u) => h('div', {}, h('div', { class: 'font-medium' }, u.displayName || '—'), h('div', { class: 'text-xs text-muted' }, u.email || '')) },
      { label: 'Rol', render: (u) => roleNames[u.role] || u.role || '—' },
      { label: 'Estado', render: (u) => statusBadge(u.status) },
      { label: 'Última acción', render: (u) => formatDateTime(u.updatedAt) },
      {
        label: 'Acciones', class: 'actions-cell',
        render: (u) => {
          const buttons = [];
          if (u.status === 'INVITED' && can('users:create')) {
            buttons.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              try {
                await sendActivationLink(u.email);
                toast.success('Enlace de activación enviado a ' + u.email);
              } catch (err) { toast.error(mapFirebaseError(err).message); }
            } }, 'Reenviar enlace'));
          }
          if (u.status === 'ACTIVE' && can('users:disable') && u.id !== (currentUser() ? currentUser().uid : '')) {
            buttons.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              const ok = await confirmDialog({ title: 'Desactivar cuenta', message: `¿Desactivar a ${u.displayName}? No podrá iniciar sesión.`, okLabel: 'Desactivar', danger: true });
              if (!ok) return;
              try {
                await setUserStatus(u.id, 'DISABLED');
                await audit('user.disable', 'user', u.id);
                toast.success('Cuenta desactivada.');
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              } catch (err) { toast.error(mapFirebaseError(err).message); }
            } }, 'Desactivar'));
          }
          if (u.status === 'DISABLED' && (can('users:update') || can('users:disable'))) {
            buttons.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              try {
                await setUserStatus(u.id, 'ACTIVE');
                await audit('user.activate', 'user', u.id);
                toast.success('Cuenta reactivada.');
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              } catch (err) { toast.error(mapFirebaseError(err).message); }
            } }, 'Reactivar'));
          }
          return buttons.length ? h('div', { class: 'actions-cell' }, ...buttons) : '';
        },
      },
    ],
    rows,
    empty: emptyBlock('Sin usuarios registrados.', '👤'),
  }));
}

function openInviteModal() {
  const displayName = textInput('iu-name', { placeholder: 'Nombre completo' });
  const email = textInput('iu-email', { type: 'email', placeholder: 'usuario@colegio.edu.do' });
  const roleSel = selectInput('iu-role', [], '', { placeholder: 'Cargando roles…' });

  listSystemRoles()
    .then((roles) => {
      roleSel.innerHTML = '';
      roleSel.appendChild(new Option('Seleccionar rol…', ''));
      roles.forEach((r) => roleSel.appendChild(new Option(r.name, r.key)));
      if (!roles.length) roleSel.appendChild(new Option('Ejecuta el seed del sistema primero', ''));
    })
    .catch(() => toast.error('No se pudieron cargar los roles.'));

  const form = h('form', {},
    field('Nombre completo *', displayName),
    field('Correo electrónico *', email, 'Se creará la cuenta sin contraseña: el usuario la define con el enlace de activación.'),
    field('Rol *', roleSel),
  );

  const { close, body } = openModal({ title: 'Invitar usuario', body: form, footer: [h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close() }, 'Cancelar')] });
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Crear invitación');
  btn.addEventListener('click', async () => {
    if (!displayName.value.trim() || !isEmail(email.value) || !roleSel.value) {
      toast.error('Completa nombre, correo válido y rol.'); return;
    }
    const reset = busyButton(btn, 'Creando…');
    try {
      const result = await inviteUser({ email: email.value, displayName: displayName.value, roleKey: roleSel.value });
      toast.success('Usuario creado. Envíale el enlace de activación.');
      await audit('user.invite', 'user', result.uid, { after: { email: result.email, role: result.role } });
      try { await sendActivationLink(email.value); toast.info('Enlace de activación enviado a ' + result.email); } catch (e) { /* el admin puede reenviarlo */ }
      close();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      reset();
      toast.error(mapFirebaseError(err).message);
    }
  });
  body.closest('.modal').querySelector('.modal-footer').appendChild(btn);
}
