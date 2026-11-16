'use strict';

/**
 * Catálogo de permisos y roles del sistema.
 * Fuente de verdad compartida entre el seed y las Cloud Functions.
 */

// Acciones disponibles por módulo (para expandir el comodín "modulo:*").
const MODULE_ACTIONS = {
  students: ['read', 'create', 'update', 'delete'],
  guardians: ['read', 'create', 'update', 'delete'],
  enrollments: ['read', 'create', 'update', 'delete'],
  teachers: ['read', 'create', 'update', 'delete'],
  staff: ['read', 'create', 'update', 'delete'],
  academic: ['read', 'manage'],
  schedules: ['read', 'manage'],
  attendance: ['read', 'write'],
  evaluations: ['read', 'manage'],
  grades: ['read', 'write'],
  finance: ['read', 'manage'],
  payments: ['read', 'create'],
  invoices: ['read', 'manage'],
  documents: ['read', 'upload', 'delete'],
  announcements: ['read', 'create', 'manage'],
  notifications: ['read', 'send'],
};

// Permisos de plataforma (sin comodín por módulo).
const CORE_PERMISSIONS = [
  'schools:read',
  'schools:update',
  'settings:read',
  'settings:manage',
  'users:read',
  'users:create',
  'users:update',
  'users:disable',
  'roles:read',
  'roles:manage',
  'audit:read',
  'reports:read',
];

const PERMISSION_DESCRIPTIONS = {
  'schools:read': 'Ver datos de la institución',
  'schools:update': 'Actualizar identidad/suscripción de la institución',
  'settings:read': 'Ver configuración',
  'settings:manage': 'Editar configuración',
  'users:read': 'Listar/ver usuarios',
  'users:create': 'Invitar/crear usuarios',
  'users:update': 'Editar usuarios',
  'users:disable': 'Desactivar/activar cuentas',
  'roles:read': 'Ver roles',
  'roles:manage': 'Gestionar roles personalizados',
  'audit:read': 'Leer auditoría',
  'reports:read': 'Ver reportes',
  'students:read': 'Ver estudiantes', 'students:create': 'Crear estudiantes',
  'students:update': 'Editar estudiantes', 'students:delete': 'Eliminar estudiantes',
  'guardians:read': 'Ver tutores', 'guardians:create': 'Crear tutores',
  'guardians:update': 'Editar tutores', 'guardians:delete': 'Eliminar tutores',
  'enrollments:read': 'Ver matrículas', 'enrollments:create': 'Crear matrículas',
  'enrollments:update': 'Editar matrículas', 'enrollments:delete': 'Eliminar matrículas',
  'teachers:read': 'Ver docentes', 'teachers:create': 'Crear docentes',
  'teachers:update': 'Editar docentes', 'teachers:delete': 'Eliminar docentes',
  'staff:read': 'Ver personal', 'staff:create': 'Crear personal',
  'staff:update': 'Editar personal', 'staff:delete': 'Eliminar personal',
  'academic:read': 'Ver estructura académica', 'academic:manage': 'Gestionar estructura académica',
  'schedules:read': 'Ver horarios', 'schedules:manage': 'Gestionar horarios',
  'attendance:read': 'Ver asistencia', 'attendance:write': 'Registrar asistencia',
  'evaluations:read': 'Ver evaluaciones', 'evaluations:manage': 'Gestionar evaluaciones',
  'grades:read': 'Ver calificaciones', 'grades:write': 'Registrar calificaciones',
  'finance:read': 'Ver finanzas', 'finance:manage': 'Gestionar finanzas',
  'payments:read': 'Ver pagos', 'payments:create': 'Registrar/anular pagos',
  'invoices:read': 'Ver facturas', 'invoices:manage': 'Gestionar facturas',
  'documents:read': 'Ver documentos', 'documents:upload': 'Subir documentos',
  'documents:delete': 'Eliminar documentos',
  'announcements:read': 'Ver anuncios', 'announcements:create': 'Crear anuncios',
  'announcements:manage': 'Gestionar anuncios',
  'notifications:read': 'Ver notificaciones', 'notifications:send': 'Enviar notificaciones',
};

/**
 * Lista completa del catálogo de permisos (para sembrar `permissions/{key}`).
 */
function buildPermissionCatalog() {
  const catalog = [];
  for (const perm of CORE_PERMISSIONS) {
    const [module, action] = perm.split(':');
    catalog.push({
      key: perm,
      module,
      action,
      description: PERMISSION_DESCRIPTIONS[perm] || '',
    });
  }
  for (const [module, actions] of Object.entries(MODULE_ACTIONS)) {
    for (const action of actions) {
      const key = `${module}:${action}`;
      catalog.push({
        key,
        module,
        action,
        description: PERMISSION_DESCRIPTIONS[key] || '',
      });
    }
  }
  return catalog;
}

/**
 * Especificaciones de rol. `modulo:*` se expande con MODULE_ACTIONS.
 * `*` (SUPER_ADMIN) = todos los permisos.
 */
const ROLE_SPECS = {
  SUPER_ADMIN: ['*'],

  SCHOOL_ADMIN: [
    'schools:read', 'settings:read', 'settings:manage',
    'users:read', 'users:create', 'users:update', 'users:disable',
    'roles:read', 'audit:read', 'reports:read',
    'students:*', 'guardians:*', 'enrollments:*', 'teachers:*', 'staff:*',
    'academic:*', 'schedules:*', 'attendance:*', 'evaluations:*', 'grades:*',
    'finance:*', 'payments:*', 'invoices:*', 'documents:*',
    'announcements:*', 'notifications:*',
  ],

  DIRECTOR: [
    'schools:read', 'settings:read', 'users:read',
    'students:read', 'guardians:read', 'enrollments:read',
    'teachers:read', 'staff:read', 'academic:read', 'schedules:read',
    'attendance:read', 'evaluations:read', 'grades:read',
    'reports:read', 'documents:read',
    'announcements:create', 'announcements:manage', 'notifications:send',
    'audit:read',
  ],

  SECRETARY: [
    'schools:read', 'settings:read', 'users:read',
    'students:*', 'guardians:*', 'enrollments:*',
    'attendance:read', 'attendance:write',
    'documents:*', 'announcements:*', 'notifications:send',
    'schedules:read', 'reports:read',
  ],

  ACCOUNTANT: [
    'schools:read', 'settings:read', 'users:read',
    'finance:*', 'payments:*', 'invoices:*',
    'students:read', 'guardians:read', 'enrollments:read',
    'reports:read', 'documents:read', 'notifications:send',
  ],

  TEACHER: [
    'schools:read',
    'attendance:read', 'attendance:write', 'grades:read', 'grades:write',
    'evaluations:read', 'students:read', 'schedules:read',
    'announcements:read', 'documents:read', 'notifications:read',
  ],

  GUARDIAN: ['schools:read', 'announcements:read', 'notifications:read'],

  STUDENT: ['schools:read', 'announcements:read', 'notifications:read'],
};

const ROLE_DESCRIPTIONS = {
  SUPER_ADMIN: 'Superadministrador (global)',
  SCHOOL_ADMIN: 'Administrador de institución',
  DIRECTOR: 'Director',
  SECRETARY: 'Secretaría',
  ACCOUNTANT: 'Contabilidad',
  TEACHER: 'Docente',
  GUARDIAN: 'Tutor',
  STUDENT: 'Estudiante',
};

/** Expande una especificación de rol a una lista plana de permisos. */
function resolvePermissions(specs) {
  if (specs.includes('*')) {
    return buildPermissionCatalog().map((p) => p.key);
  }
  const out = new Set();
  for (const spec of specs) {
    if (spec.endsWith(':*')) {
      const module = spec.slice(0, -2);
      const actions = MODULE_ACTIONS[module];
      if (!actions) throw new Error(`Módulo desconocido en rol: ${module}`);
      for (const action of actions) out.add(`${module}:${action}`);
    } else {
      out.add(spec);
    }
  }
  return [...out];
}

/** Permisos efectivos de un rol. */
function rolePermissions(roleKey) {
  const specs = ROLE_SPECS[roleKey];
  if (!specs) return null;
  return resolvePermissions(specs);
}

module.exports = {
  MODULE_ACTIONS,
  CORE_PERMISSIONS,
  ROLE_SPECS,
  ROLE_DESCRIPTIONS,
  buildPermissionCatalog,
  resolvePermissions,
  rolePermissions,
};
