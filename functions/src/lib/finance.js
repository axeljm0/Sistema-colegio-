'use strict';

/**
 * Finanzas y facturación electrónica (e-CF) — República Dominicana.
 *
 * Toda la numeración fiscal (NCF) y la generación del XML del comprobante
 * viven EXCLUSIVAMENTE en Cloud Functions. Los certificados y credenciales
 * de la DGII se cargan desde variables de entorno del entorno de funciones
 * (nunca desde el cliente).
 *
 * Flujo e-CF diseñado según la Norma General 06-2018 (comprobantes fiscales
 * electrónicos) y su manual técnico de la DGII:
 *   1. Emisión   → número NCF secuencial (E31/E32) + XML e-CF
 *   2. Firma     → certificado digital .p12 (fase de configuración)
 *   3. Envío     → servicios web DGII (e-CF Recepción)  [requiere credenciales]
 *   4. Estado    → PREPARADO → FIRMADO → ENVIADO → ACEPTADO/RECHAZADO
 *
 * Si la integración no está configurada (AXVERSE_ECF_ENABLED != 'true'),
 * el comprobante queda en PREPARADO y el envío devuelve un error claro:
 * NUNCA se simula una respuesta de la DGII.
 */

const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');

const VAT_RATE = 0.18; // ITBIS vigente en RD

/**
 * Asigna el siguiente NCF electrónico (transacción; atómico).
 * Formato e-CF: serie + 2 dígitos de tipo + 8 dígitos secuenciales
 * (ej. E3100000001). types: e31 (crédito fiscal) | e32 (consumo).
 */
async function allocateNcf(schoolId, type) {
  if (!['e31', 'e32'].includes(type)) {
    const e = new Error('Tipo de comprobante inválido.');
    e.code = 'invalid-argument';
    throw e;
  }
  const counterRef = admin.firestore()
    .collection('schools').doc(schoolId)
    .collection('counters').doc(`ncf_${type}`);

  const result = await admin.firestore().runTransaction(async (tx) => {
    const doc = await tx.get(counterRef);
    const seq = (doc.exists ? doc.data().seq || 0 : 0) + 1;
    tx.set(counterRef, { seq, type, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return seq;
  });
  return `${type.toUpperCase()}${String(result).padStart(8, '0')}`;
}

/** Número correlativo de factura interna (INV-000001). */
async function allocateInvoiceNumber(schoolId) {
  const counterRef = admin.firestore()
    .collection('schools').doc(schoolId)
    .collection('counters').doc('invoices');
  const result = await admin.firestore().runTransaction(async (tx) => {
    const doc = await tx.get(counterRef);
    const seq = (doc.exists ? doc.data().seq || 0 : 0) + 1;
    tx.set(counterRef, { seq, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return seq;
  });
  return `INV-${String(result).padStart(6, '0')}`;
}

/**
 * Genera el XML del e-CF (Factura Electrónica) según la estructura del
 * manual técnico de la DGII. El XML producido debe validarse contra el XSD
 * oficial y firmarse digitalmente antes del envío (fase de integración).
 */
function buildEcfXml(invoice, school, eInvoice) {
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

  const issued = invoice.issuedAt && invoice.issuedAt.toDate
    ? invoice.issuedAt.toDate()
    : new Date();
  const fecha = issued.toISOString().slice(0, 10);
  const vat = Number(invoice.tax || 0);
  const subtotal = Number(invoice.subtotal || 0);
  const total = Number(invoice.total || 0);

  const receiver = invoice.receiver || {};
  const lines = invoice.lines || [];

  const items = lines.map((line, i) => [
    '    <Detalle item="' + (i + 1) + '">',
    '      <NombreItem>' + esc(line.conceptName) + '</NombreItem>',
    '      <Cantidad>1</Cantidad>',
    '      <PrecioUnitario>' + line.amount.toFixed(2) + '</PrecioUnitario>',
    '      <MontoItem>' + line.amount.toFixed(2) + '</MontoItem>',
    '    </Detalle>',
  ].join('\n')).join('\n');

  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<eCF xmlns="http://dgii.gov.do/ecf">'
    + '<VersionEsquema>1.1</VersionEsquema>'
    + '<Encabezado>'
    + '<Version>1.0</Version>'
    + '<NCF>' + esc(eInvoice.ncf) + '</NCF>'
    + '<FechaEmision>' + fecha + '</FechaEmision>'
    + '<TipoECF>' + esc(eInvoice.ncf.startsWith('E31') ? '31' : '32') + '</TipoECF>'
    + '<Emisor>'
    + '<RNCEmisor>' + esc(school.rnc) + '</RNCEmisor>'
    + '<RazonSocialEmisor>' + esc(school.name) + '</RazonSocialEmisor>'
    + '<DireccionEmisor>' + esc(school.address && school.address.line1) + '</DireccionEmisor>'
    + '<CorreoEmisor>' + esc(school.email) + '</CorreoEmisor>'
    + '</Emisor>'
    + '<Receptor>'
    + '<RNCReceptor>' + esc(receiver.rnc || '') + '</RNCReceptor>'
    + '<RazonSocialReceptor>' + esc(receiver.name || '') + '</RazonSocialReceptor>'
    + '<CorreoReceptor>' + esc(receiver.email || '') + '</CorreoReceptor>'
    + '</Receptor>'
    + '<Totales>'
    + '<MontoGravadoTotal>' + subtotal.toFixed(2) + '</MontoGravadoTotal>'
    + '<ITBISTotal>' + vat.toFixed(2) + '</ITBISTotal>'
    + '<MontoTotal>' + total.toFixed(2) + '</MontoTotal>'
    + '</Totales>'
    + '</Encabezado>'
    + '<DetallesItems>'
    + items
    + '</DetallesItems>'
    + '</eCF>';
}

/**
 * La integración con los servicios web de la DGII solo se ejecuta cuando el
 * entorno de Cloud Functions declara explícitamente su configuración.
 * Sin configuración se rechaza la operación: no hay simulaciones.
 */
function isDgiiConfigured() {
  return process.env.AXVERSE_ECF_ENABLED === 'true'
    && !!process.env.AXVERSE_ECF_ENDPOINT
    && !!process.env.AXVERSE_ECF_CERT_PASSWORD;
}

module.exports = { allocateNcf, allocateInvoiceNumber, buildEcfXml, isDgiiConfigured, VAT_RATE };
