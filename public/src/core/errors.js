/* Errores de aplicación: códigos de Firebase → mensajes en español. */

const AUTH_MESSAGES = {
  'auth/invalid-email': 'El correo electrónico no es válido.',
  'auth/user-disabled': 'La cuenta está desactivada. Contacta al administrador.',
  'auth/user-not-found': 'No existe una cuenta con ese correo.',
  'auth/wrong-password': 'La contraseña es incorrecta.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento e intenta de nuevo.',
  'auth/network-request-failed': 'Error de red. Verifica tu conexión.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo.',
  'auth/weak-password': 'La contraseña es demasiado débil.',
  'auth/operation-not-allowed': 'El método de acceso no está habilitado.',
  'permission-denied': 'No tienes permisos para realizar esta acción.',
  'unauthenticated': 'Debes iniciar sesión para continuar.',
  'failed-precondition': 'La operación no puede ejecutarse en el estado actual.',
  'already-exists': 'El registro ya existe.',
  'not-found': 'El registro solicitado no existe.',
  'invalid-argument': 'Los datos enviados no son válidos.',
  'resource-exhausted': 'Se alcanzó el límite de operaciones. Intenta más tarde.',
};

export class AppError extends Error {
  constructor(code, message) {
    super(message || AUTH_MESSAGES[code] || 'Ocurrió un error inesperado.');
    this.code = code;
  }
}

export function mapFirebaseError(err) {
  if (err instanceof AppError) return err;
  const code = err && (err.code || (err.cause && err.cause.code));
  if (code && AUTH_MESSAGES[code]) return new AppError(code, AUTH_MESSAGES[code]);
  if (code && code.startsWith('auth/')) return new AppError(code, 'No se pudo completar la operación. Verifica los datos.');
  return new AppError('internal', err && err.message ? err.message : 'Ocurrió un error inesperado.');
}
