/* Constantes compartidas del sistema (etiquetas en español, navegación). */

export const STATUS_BADGES = {
  ACTIVE: ['Activo', 'badge-success'],
  INACTIVE: ['Inactivo', 'badge-neutral'],
  INVITED: ['Invitado', 'badge-warning'],
  DISABLED: ['Desactivado', 'badge-danger'],
  PENDING: ['Pendiente', 'badge-warning'],
  PARTIAL: ['Parcial', 'badge-warning'],
  PAID: ['Pagado', 'badge-success'],
  WAIVED: ['Exonerado', 'badge-neutral'],
  ENROLLED: ['Matriculado', 'badge-success'],
  WITHDRAWN: ['Retirado', 'badge-neutral'],
  PROMOTED: ['Promovido', 'badge-info'],
  GRADUATED: ['Graduado', 'badge-info'],
  TRANSFERRED: ['Trasladado', 'badge-neutral'],
  APPLIED: ['Aplicado', 'badge-success'],
  VOID: ['Anulado', 'badge-danger'],
  REFUNDED: ['Reembolsado', 'badge-warning'],
  ISSUED: ['Emitida', 'badge-info'],
  CANCELLED: ['Anulada', 'badge-danger'],
  SUSPENDED: ['Suspendida', 'badge-danger'],
  PREPARADO: ['Preparado', 'badge-neutral'],
  ENVIADO: ['Enviado', 'badge-info'],
  ACEPTADO: ['Aceptado', 'badge-success'],
  RECHAZADO: ['Rechazado', 'badge-danger'],
  PRESENT: ['Presente', 'badge-success'],
  ABSENT: ['Ausente', 'badge-danger'],
  LATE: ['Tardanza', 'badge-warning'],
  EXCUSED: ['Justificada', 'badge-info'],
};

export const PAYMENT_METHODS = [
  ['EFECTIVO', 'Efectivo'],
  ['TRANSFERENCIA', 'Transferencia bancaria'],
  ['CHEQUE', 'Cheque'],
  ['TARJETA', 'Tarjeta'],
  ['DEPOSITO', 'Depósito'],
];

export const FREQUENCIES = [
  ['MENSUAL', 'Mensual'],
  ['UNICA', 'Única'],
  ['ANUAL', 'Anual'],
];

export const RELATIONSHIPS = [
  ['MADRE', 'Madre'],
  ['PADRE', 'Padre'],
  ['TUTOR', 'Tutor legal'],
  ['OTRO', 'Otro'],
];

export const NCF_TYPES = [
  ['e31', 'Factura de Crédito Fiscal Electrónica (e31)'],
  ['e32', 'Factura de Consumo Electrónica (e32)'],
];

export const LEVELS = [
  ['INICIAL', 'Nivel Inicial'],
  ['PRIMARIA', 'Primaria'],
  ['SECUNDARIA', 'Secundaria'],
];

export const GENDERS = [
  ['M', 'Masculino'],
  ['F', 'Femenino'],
];

const NAV_ICONS = {
  dashboard: '<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" fill="currentColor"/>',
  students: '<path d="M12 3L1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.72-5-2.72v-3.72L12 15l5-2.73v3.72z" fill="currentColor"/>',
  academic: '<path d="M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z" fill="currentColor"/>',
  finance: '<path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z" fill="currentColor"/>',
  invoices: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 4h5v2h-5V7zm0 4h5v2h-5v-2zm-5-4h2v2H7V7zm0 4h2v2H7v-2zm2 6H7v-2h2v2zm2 0v-2h5v2h-5z" fill="currentColor"/>',
  reports: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z" fill="currentColor"/>',
  settings: '<path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" fill="currentColor"/>',
  users: '<path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" fill="currentColor"/>',
  logout: '<path d="M17 7l-1.41 1.41L17.17 10H9v2h8.17l-1.58 1.58L17 15l4-4zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" fill="currentColor"/>',
};

export const NAV = [
  { section: 'Principal' },
  { route: '#/dashboard', label: 'Panel general', icon: 'dashboard' },
  { section: 'Académico' },
  { route: '#/students', label: 'Estudiantes', icon: 'students', perm: 'students:read' },
  { route: '#/academic', label: 'Estructura académica', icon: 'academic', perm: 'academic:read' },
  { section: 'Finanzas' },
  { route: '#/finance', label: 'Finanzas y cobros', icon: 'finance', perm: 'finance:read' },
  { route: '#/invoices', label: 'Facturación e-CF', icon: 'invoices', perm: 'invoices:read' },
  { route: '#/reports', label: 'Reportes', icon: 'reports', perm: 'reports:read' },
  { section: 'Administración' },
  { route: '#/users', label: 'Usuarios', icon: 'users', perm: 'users:read' },
  { route: '#/settings', label: 'Configuración', icon: 'settings', perm: 'settings:read' },
];

export function navIcon(name) { return NAV_ICONS[name] || ''; }
