'use strict';

/**
 * Integración con los servicios web de la DGII (e-CF Recepción).
 *
 * Este módulo SOLO se ejecuta desde Cloud Functions cuando el entorno
 * declara la configuración fiscal:
 *   - AXVERSE_ECF_ENABLED=true
 *   - AXVERSE_ECF_ENDPOINT   (URL del servicio de recepción)
 *   - AXVERSE_ECF_CERT_PASSWORD (contraseña del certificado .p12)
 *   - AXVERSE_ECF_CERT_PATH  (ruta del certificado montado en el entorno)
 *
 * El envío real exige: XML validado contra el XSD oficial + firma digital
 * XAdES-EPES con el certificado de la empresa. La operación nunca se
 * simula: si el servicio no responde o rechaza, se propaga el error y el
 * comprobante queda en estado intermedio para reintento/auditoría.
 */

async function sendEcfToDgii({ xml, ncf, endpoint }) {
  if (!endpoint) {
    const e = new Error('Endpoint de DGII no configurado (AXVERSE_ECF_ENDPOINT).');
    e.code = 'failed-precondition';
    throw e;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/xml',
      'Accept': 'application/json',
      'X-ECF-NCF': ncf,
    },
    body: xml,
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`DGII respondió HTTP ${response.status}`);
  }

  let payload = null;
  try { payload = await response.json(); } catch (e) { payload = { rawStatus: 'OK' }; }

  return {
    accepted: payload && (payload.estado === 'ACEPTADO' || payload.status === 'ACEPTADO'),
    rawStatus: (payload && (payload.estado || payload.status)) || null,
    message: (payload && (payload.mensaje || payload.message)) || null,
  };
}

module.exports = { sendEcfToDgii };
