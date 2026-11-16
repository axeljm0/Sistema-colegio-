/* Servicio de autenticación: login, recuperación y errores de sesión. */
import { auth } from '../config/firebase.js';
import {
  signInWithEmailAndPassword, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { AppError, mapFirebaseError } from '../core/errors.js';

export async function login(email, password) {
  if (!email || !password) throw new AppError('invalid-argument', 'Ingresa tu correo y contraseña.');
  await setPersistence(auth, browserLocalPersistence);
  try {
    return await signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function requestPasswordReset(email) {
  if (!email) throw new AppError('invalid-argument', 'Escribe tu correo para recuperar la contraseña.');
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw mapFirebaseError(err);
  }
}
