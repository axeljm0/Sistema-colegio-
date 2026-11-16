/* Módulo: Configuración — datos de la institución, configuración académica,
   financiera y fiscal (e-CF). */
import { schoolId, school, can, isSuperAdmin } from '../core/session.js';
import { h } from '../core/dom.js';
import { toast } from '../components/toast.js';
import { openModal } from '../components/modal.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, field, textInput, selectInput,
  checkboxInput, alert, statusBadge,
} from '../components/ui.js';
import { updateSchoolSettings } from '../services/schools.service.js';
import { getStorage, ref, uploadBytes } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js';

export const title = 'Configuración';
export const perm = 'settings:read';

export async function render(container) {
  const sid = schoolId();
  const sch = school();
  if (!sch) {
    container.appendChild(alert('warning', 'No hay institución asociada a tu cuenta.'));
    return;
  }
  const canManage = can('settings:manage');

  container.appendChild(pageHeader(
    'Configuración de la institución',
    'Identidad, configuración académica, financiera y fiscal',
  ));

  const sub = h('div', { class: 'card' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Estado de la cuenta'), statusBadge(sch.subscription?.status || sch.status || 'ACTIVE')),
    h('div', { class: 'card-body' },
      h('div', { class: 'grid-3' },
        h('div', {}, h('div', { class: 'stat-label' }, 'Plan'), h('div', { class: 'font-medium' }, sch.subscription?.plan || '—')),
        h('div', {}, h('div', { class: 'stat-label' }, 'ID de institución'), h('div', { class: 'font-medium text-xs' }, sch.id)),
        h('div', {}, h('div', { class: 'stat-label' }, 'Moneda'), h('div', { class: 'font-medium' }, sch.financialConfig?.currency || 'DOP')),
      ),
    ),
  );
  container.appendChild(sub);

  /* ---------- Identidad ---------- */
  const name = textInput('cfg-name', { value: sch.name || '' });
  const rnc = textInput('cfg-rnc', { value: sch.rnc || '' });
  const phone = textInput('cfg-phone', { value: sch.phone || '', type: 'tel' });
  const email = textInput('cfg-email', { value: sch.email || '', type: 'email' });
  const line1 = textInput('cfg-line1', { value: sch.address?.line1 || '' });
  const city = textInput('cfg-city', { value: sch.address?.city || '' });
  const province = textInput('cfg-province', { value: sch.address?.province || '' });
  const logoUrl = h('input', { type: 'file', id: 'cfg-logo', accept: 'image/*' });

  const identityForm = h('form', {},
    h('div', { class: 'form-row' }, field('Nombre de la institución', name), field('RNC', rnc)),
    h('div', { class: 'form-row' }, field('Teléfono', phone), field('Correo institucional', email)),
    h('div', { class: 'form-row' }, field('Dirección', line1), field('Ciudad', city)),
    h('div', { class: 'form-row' }, field('Provincia', province), field('Logotipo', logoUrl)),
  );

  const identityCard = h('div', { class: 'card mt-4' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Datos de la institución')),
    h('div', { class: 'card-body' }, identityForm),
  );
  container.appendChild(identityCard);

  /* ---------- Configuración académica ---------- */
  const periodsPerYear = h('input', { type: 'number', id: 'cfg-periods', min: '1', max: '6', value: sch.academicConfig?.periodsPerYear ?? 4 });
  const gradingScale = h('input', { type: 'number', id: 'cfg-scale', min: '1', value: sch.academicConfig?.gradingScale ?? 100 });
  const academicCard = h('div', { class: 'card mt-4' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Configuración académica')),
    h('div', { class: 'card-body' },
      h('div', { class: 'form-row' },
        field('Períodos por año', periodsPerYear),
        field('Escala de calificación', gradingScale, 'Ej. 100 (escala de 0 a 100).'),
      ),
    ),
  );
  container.appendChild(academicCard);

  /* ---------- Configuración fiscal (e-CF) ---------- */
  const ncfEnabled = checkboxInput('cfg-ncf', 'Emisión de comprobantes fiscales electrónicos (e-CF) habilitada', !!(sch.fiscalConfig && sch.fiscalConfig.ncfEnabled));
  const fiscalCard = h('div', { class: 'card mt-4' },
    h('div', { class: 'card-header' }, h('h3', {}, 'Facturación electrónica (e-CF · DGII)')),
    h('div', { class: 'card-body' },
      h('div', { class: 'form-field' }, ncfEnabled),
      alert('info', 'El envío a la DGII se realiza desde Cloud Functions con certificado digital. '
        + 'Sin la integración configurada, los comprobantes se generan con NCF secuencial (E31/E32), '
        + 'XML e-CF y quedan en estado PREPARADO: nunca se simula una respuesta fiscal.'),
    ),
  );
  container.appendChild(fiscalCard);

  if (canManage) {
    const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Guardar configuración');
    container.appendChild(h('div', { class: 'mt-6 no-print' }, saveBtn));
    saveBtn.addEventListener('click', async () => {
      const reset = busyButton(saveBtn, 'Guardando…');
      try {
        let newLogoUrl = sch.logoUrl || null;
        const file = logoUrl.files && logoUrl.files[0];
        if (file) {
          const path = `schools/${sid}/logos/${Date.now()}_${file.name}`;
          const storageRef = ref(getStorage(), path);
          await uploadBytes(storageRef, file, { contentType: file.type });
          newLogoUrl = path;
        }
        await updateSchoolSettings(sid, {
          name: name.value.trim(),
          address: { line1: line1.value.trim(), city: city.value.trim(), province: province.value.trim() },
          phone: phone.value.trim() || null,
          email: email.value.trim() || null,
          logoUrl: newLogoUrl,
          academicConfig: {
            periodsPerYear: Number(periodsPerYear.value) || 4,
            gradingScale: Number(gradingScale.value) || 100,
          },
          fiscalConfig: {
            ...(sch.fiscalConfig || {}),
            ncfEnabled: ncfEnabled.querySelector('input').checked,
          },
        });
        toast.success('Configuración guardada.');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } catch (err) {
        reset();
        toast.error('No se pudo guardar: ' + err.message);
      }
    });
  }
}
