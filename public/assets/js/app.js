/* Punto de entrada de la app (dashboard.html): sesión → shell → router. */
import { initSession } from '../../src/core/session.js';
import { AppError } from '../../src/core/errors.js';
import { renderShell } from '../../src/components/layout.js';
import { register, render } from '../../src/core/router.js';
import { markActiveNav } from '../../src/components/layout.js';

import * as dashboard from '../../src/modules/dashboard.js';
import * as students from '../../src/modules/students.js';
import * as studentDetail from '../../src/modules/student-detail.js';
import * as academic from '../../src/modules/academic.js';
import * as finance from '../../src/modules/finance.js';
import * as invoices from '../../src/modules/invoices.js';
import * as reports from '../../src/modules/reports.js';
import * as users from '../../src/modules/users.js';
import * as settings from '../../src/modules/settings.js';

register('#/dashboard', dashboard);
register('#/students', students);
register('#/students/:id', studentDetail);
register('#/academic', academic);
register('#/finance', finance);
register('#/invoices', invoices);
register('#/reports', reports);
register('#/users', users);
register('#/settings', settings);

const appRoot = document.getElementById('app');

try {
  const result = await initSession();
  if (!result) {
    location.replace('./login.html');
  } else {
    renderShell(appRoot);
    if (!location.hash) location.hash = '#/dashboard';
    markActiveNav();
    await render();
    window.addEventListener('hashchange', markActiveNav);
  }
} catch (err) {
  const message = err instanceof AppError ? err.message : 'Error al iniciar la sesión.';
  appRoot.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'empty-block';
  box.innerHTML = `<div class="empty-icon">⚠️</div><h3>${message}</h3><p><a href="./login.html">Volver a iniciar sesión</a></p>`;
  appRoot.appendChild(box);
}
