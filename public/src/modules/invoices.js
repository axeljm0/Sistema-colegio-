/* Módulo: Facturación — facturas, comprobantes e-CF y representación impresa. */
import { db, functions as fbFunctions } from '../config/firebase.js';
import {
  collection, query, where, orderBy, getDocs, limit, doc, getDoc,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
import { schoolId, school, can } from '../core/session.js';
import { h } from '../core/dom.js';
import { toast } from '../components/toast.js';
import {
  pageHeader, dataTable, emptyBlock, busyButton, statusBadge, alert, csvExport,
} from '../components/ui.js';
import { invoicesRepo, eInvoicesRepo } from '../services/academic.service.js';
import { audit } from '../services/schools.service.js';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format.js';
import { mapFirebaseError } from '../core/errors.js';

export const title = 'Facturación';
export const perm = 'invoices:read';

export async function render(container, params, query) {
  const sid = schoolId();
  if (query.detail) {
    await renderDetail(container, query.detail);
    return;
  }

  container.appendChild(pageHeader(
    'Facturación e-CF',
    'Facturas y comprobantes fiscales electrónicos (DGII)',
  ));

  const tableWrap = h('div', {}, h('div', { class: 'loading-block' }, h('div', { class: 'spinner spinner-lg' })));
  container.appendChild(tableWrap);

  const [invoices, eInvoices] = await Promise.all([
    invoicesRepo.list(sid, { orderBy: 'issuedAt', orderDir: 'desc', max: 200 }),
    eInvoicesRepo.list(sid, { orderBy: 'issuedAt', orderDir: 'desc', max: 200 }),
  ]);
  const eByInvoice = new Map(eInvoices.map((e) => [e.invoiceId, e]));

  tableWrap.innerHTML = '';
  tableWrap.appendChild(h('div', { class: 'card' },
    h('div', { class: 'card-header' },
      h('h3', {}, `Facturas (${invoices.length})`),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
        csvExport('facturas.csv', ['Número', 'NCF', 'Estudiante', 'Subtotal', 'ITBIS', 'Total', 'Estado', 'e-CF'],
          invoices.map((i) => [i.number, i.ncf || '', i.studentName || i.studentId, i.subtotal, i.tax, i.total, i.status, eByInvoice.get(i.id)?.status || '']));
      } }, 'Exportar CSV'),
    ),
    h('div', { class: 'card-body flush' }, dataTable({
      columns: [
        { label: 'Factura', render: (i) => h('button', { class: 'row-link', onclick: () => { location.hash = `#/invoices?detail=${i.id}`; } }, i.number || i.id) },
        { label: 'NCF', render: (i) => i.ncf ? h('span', { class: 'font-medium' }, i.ncf) : h('span', { class: 'badge badge-neutral' }, 'Sin NCF') },
        { label: 'Estudiante', render: (i) => h('a', { class: 'row-link', href: `#/students/${i.studentId}` }, i.studentName || i.studentId) },
        { label: 'Subtotal', class: 'num', render: (i) => formatCurrency(i.subtotal) },
        { label: 'ITBIS', class: 'num', render: (i) => formatCurrency(i.tax) },
        { label: 'Total', class: 'num', render: (i) => formatCurrency(i.total) },
        { label: 'Estado e-CF', render: (i) => {
          const e = eByInvoice.get(i.id);
          if (!i.electronic) return h('span', { class: 'badge badge-neutral' }, 'Interna');
          return e ? statusBadge(e.status) : h('span', { class: 'badge badge-neutral' }, '—');
        } },
        {
          label: 'Acciones', class: 'actions-cell',
          render: (i) => {
            const e = eByInvoice.get(i.id);
            if (!e) return '';
            return can('invoices:manage') && (e.status === 'PREPARADO')
              ? h('button', { class: 'btn btn-secondary btn-sm', onclick: () => submitEcf(e.id, e.ncf) }, 'Enviar a DGII')
              : '';
          },
        },
      ],
      rows: invoices,
      empty: emptyBlock('Aún no hay facturas emitidas.', '🧾'),
    })),
  ));
}

export async function renderDetail(container, invoiceId) {
  const sid = schoolId();
  const [invoice, eInvoice] = await Promise.all([
    invoicesRepo.get(sid, invoiceId),
    eInvoicesRepo.list(sid, { filters: [where('invoiceId', '==', invoiceId)], orderBy: null, max: 1 }).then((r) => r[0] || null),
  ]);
  if (!invoice) {
    container.appendChild(emptyBlock('Factura no encontrada.', '🧾'));
    return;
  }
  const sch = school();

  container.appendChild(h('div', { class: 'page-header no-print' },
    h('div', {},
      h('a', { href: '#/invoices', class: 'text-sm' }, '← Facturación'),
      h('h1', {}, `Factura ${invoice.number}`),
    ),
    h('div', { class: 'page-actions' },
      h('button', { class: 'btn btn-secondary', onclick: () => window.print() }, '🖨️ Imprimir / PDF'),
      eInvoice && eInvoice.status === 'PREPARADO' && can('invoices:manage')
        ? h('button', { class: 'btn btn-primary', onclick: () => submitEcf(eInvoice.id, eInvoice.ncf) }, 'Enviar a DGII') : null,
    ),
  ));

  const card = h('div', { class: 'card' },
    h('div', { class: 'card-body' },
      h('div', { class: 'grid-2' },
        h('div', {},
          h('h3', {}, sch ? sch.name : 'Institución'),
          h('p', { class: 'text-sm text-muted' }, `RNC: ${sch ? sch.rnc : '—'}`),
          sch && sch.address ? h('p', { class: 'text-sm text-muted' },
            [sch.address.line1, sch.address.city, sch.address.province].filter(Boolean).join(', ')) : null,
        ),
        h('div', {},
          h('p', { class: 'text-sm' }, h('strong', {}, 'No. factura: '), invoice.number),
          h('p', { class: 'text-sm' }, h('strong', {}, 'NCF: '), invoice.ncf || '—'),
          h('p', { class: 'text-sm' }, h('strong', {}, 'Fecha emisión: '), formatDate(invoice.issuedAt)),
          invoice.receiver && invoice.receiver.name ? h('p', { class: 'text-sm' }, h('strong', {}, 'Receptor: '), `${invoice.receiver.name}${invoice.receiver.rnc ? ' (RNC ' + invoice.receiver.rnc + ')' : ''}`) : null,
        ),
      ),
      h('div', { class: 'table-wrap mt-6' },
        h('table', { class: 'data-table' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Concepto'), h('th', { class: 'num' }, 'Monto'),
          )),
          h('tbody', {}, (invoice.lines || []).map((line) => h('tr', {},
            h('td', {}, line.conceptName || 'Cargo'),
            h('td', { class: 'num' }, formatCurrency(line.amount)),
          ))),
        ),
      ),
      h('div', { class: 'flex justify-end mt-6' },
        h('div', { style: 'min-width:260px;' },
          h('div', { class: 'flex justify-between' }, h('span', { class: 'text-sm text-muted' }, 'Subtotal'), h('span', { class: 'font-medium' }, formatCurrency(invoice.subtotal))),
          h('div', { class: 'flex justify-between' }, h('span', { class: 'text-sm text-muted' }, 'ITBIS (18%)'), h('span', { class: 'font-medium' }, formatCurrency(invoice.tax))),
          h('div', { class: 'flex justify-between mt-2', style: 'border-top:2px solid var(--color-border);padding-top:6px;' },
            h('strong', {}, 'Total'), h('strong', {}, formatCurrency(invoice.total))),
        ),
      ),
      h('div', { class: 'mt-6 no-print' },
        h('div', { class: 'stat-label' }, 'Estado del comprobante electrónico'),
        eInvoice
          ? h('div', { class: 'flex items-center gap-2 mt-2' },
              statusBadge(eInvoice.status),
              h('span', { class: 'text-sm text-muted' },
                eInvoice.dgiiMessage ? eInvoice.dgiiMessage : 'Pendiente de envío a los servicios de la DGII.'),
            )
          : h('p', { class: 'text-sm text-muted' }, 'Factura interna (sin comprobante fiscal electrónico).'),
      ),
    ),
  );
  container.appendChild(card);

  if (eInvoice && eInvoice.xml) {
    const xmlCard = h('div', { class: 'card mt-4 no-print' },
      h('div', { class: 'card-header' }, h('h3', {}, 'XML del comprobante (e-CF)')),
      h('div', { class: 'card-body' },
        h('pre', { style: 'white-space:pre-wrap;font-size:11px;background:var(--color-surface-alt);padding:12px;border-radius:8px;overflow:auto;' }, eInvoice.xml),
      ),
    );
    container.appendChild(xmlCard);
  }
}

import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';

export async function submitEcf(eInvoiceId, ncf) {
  try {
    const fn = httpsCallable(fbFunctions, 'submitEcf');
    const result = await fn({ electronicInvoiceId: eInvoiceId });
    toast.success(`Comprobante ${ncf}: ${result.data.status}. ${result.data.message || ''}`);
    await audit('ecf.submit', 'electronicInvoice', eInvoiceId, { after: { ncf } });
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch (err) {
    toast.error(mapFirebaseError(err).message);
  }
}
