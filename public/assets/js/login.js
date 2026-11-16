/* Punto de entrada de login.html. */
import { login, requestPasswordReset } from '../../src/services/auth.service.js';
import { mapFirebaseError } from '../../src/core/errors.js';
import { busyButton } from '../../src/components/ui.js';

const form = document.getElementById('login-form');
const errorBox = document.getElementById('login-error');
const btn = document.getElementById('login-btn');
const forgotLink = document.getElementById('forgot-link');

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove('hidden');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.classList.add('hidden');
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const reset = busyButton(btn, 'Ingresando…');
  try {
    await login(email, password);
    location.replace('./dashboard.html');
  } catch (err) {
    reset();
    showError(mapFirebaseError(err).message);
  }
});

forgotLink.addEventListener('click', async (e) => {
  e.preventDefault();
  errorBox.classList.add('hidden');
  const email = document.getElementById('email').value.trim();
  if (!email) { showError('Escribe tu correo y luego presiona "¿Olvidaste tu contraseña?".'); return; }
  const reset = busyButton(forgotLink, 'Enviando…');
  try {
    await requestPasswordReset(email);
    reset();
    errorBox.classList.remove('hidden', 'alert-danger');
    errorBox.classList.add('alert-success');
    errorBox.textContent = 'Se envió un enlace de restablecimiento a tu correo.';
  } catch (err) {
    reset();
    showError(mapFirebaseError(err).message);
  }
});
