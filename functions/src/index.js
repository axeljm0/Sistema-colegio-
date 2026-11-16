'use strict';

const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');

const {
  db,
  auth,
  fail,
  validateEmail,
  requireCaller,
  isSuperAdmin,
  assertPermission,
  preventEscalation,
  loadRoleByKey,
  writeAudit,
} = require('./lib/helpers');

const {
  buildPermissionCatalog,
  rolePermissions,
  ROLE_DESCRIPTIONS,
} = require('./lib/constants');

const {
  allocateNcf,
  allocateInvoiceNumber,
  buildEcfXml,
  isDgiiConfigured,
  VAT_RATE,
} = require('./lib/finance');

admin.initializeApp();

// ============================================================================
// inviteUser — invita un usuario y asigna su rol DESDE EL BACKEND.
// El cliente nunca puede crear usuarios ni asignar roles privilegiados.
// ============================================================================
exports.inviteUser = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  assertPermission(caller, 'users:create');

  const { email, roleKey, displayName, schoolId } = request.data || {};
  validateEmail(email);
  if (!displayName || !String(displayName).trim()) {
    fail('invalid-argument', 'El nombre es obligatorio.');
  }

  // El schoolId solo puede ser distinto del propio si el llamador es SUPER_ADMIN.
  const targetSchoolId = isSuperAdmin(caller)
    ? (schoolId || null)
    : caller.schoolId;
  if (!targetSchoolId) {
    fail('invalid-argument', 'Debe indicar la institución (schoolId).');
  }

  const role = await loadRoleByKey(roleKey, targetSchoolId);
  const permissions = role.permissions || [];
  preventEscalation(caller, permissions);

  // Verifica que no exista un usuario con ese correo.
  try {
    await auth().getUserByEmail(email);
    fail('already-exists', 'Ya existe una cuenta con ese correo.');
  } catch (e) {
    if (e instanceof HttpsError) throw e; // re-lanza already-exists
    // getUserByEmail lanza auth/user-not-found si no existe: continuar.
  }

  // Crea el Auth user SIN contraseña: se activa vía enlace de restablecimiento.
  const authUser = await auth().createUser({
    email,
    displayName: String(displayName).trim(),
    emailVerified: false,
  });

  const userDoc = {
    uid: authUser.uid,
    email,
    displayName: String(displayName).trim(),
    phone: null,
    avatarUrl: null,
    schoolId: targetSchoolId,
    roleId: role.id,
    role: role.key,
    permissions,
    status: 'ACTIVE',
    preferredLanguage: 'es',
    invitedBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  try {
    await db().collection('users').doc(authUser.uid).set(userDoc);
  } catch (e) {
    // Rollback del Auth user si falla la escritura del documento.
    await auth().deleteUser(authUser.uid).catch(() => {});
    fail('internal', 'No se pudo crear el usuario.');
  }

  // Claims defensivos (espejo del rol; la fuente de verdad sigue siendo Firestore).
  await auth().setCustomUserClaims(authUser.uid, {
    schoolId: targetSchoolId,
    role: role.key,
  });

  await writeAudit({
    actor: caller,
    schoolId: targetSchoolId,
    action: 'user.invite',
    entity: 'user',
    entityId: authUser.uid,
    changes: { after: { email, role: role.key } },
    ip: request.rawRequest ? request.rawRequest.ip : null,
    userAgent: request.rawRequest ? request.rawRequest.headers['user-agent'] : null,
  });

  return {
    uid: authUser.uid,
    email,
    role: role.key,
    // En emulador el enlace se obtiene con sendPasswordResetEmail desde el cliente.
  };
});

// ============================================================================
// setUserStatus — desactiva/reactiva una cuenta (backend).
// ============================================================================
exports.setUserStatus = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  const { targetUid, status } = request.data || {};

  if (!targetUid || !['ACTIVE', 'DISABLED'].includes(status)) {
    fail('invalid-argument', 'Parámetros inválidos.');
  }
  assertPermission(caller, status === 'DISABLED' ? 'users:disable' : 'users:update');

  const targetSnap = await db().collection('users').doc(targetUid).get();
  if (!targetSnap.exists) {
    fail('not-found', 'Usuario no encontrado.');
  }
  const target = targetSnap.data();

  // Un no-super-admin solo puede gestionar usuarios de su institución
  // y no puede desactivar a un SUPER_ADMIN.
  if (!isSuperAdmin(caller)) {
    if (target.schoolId !== caller.schoolId) {
      fail('permission-denied', 'El usuario no pertenece a tu institución.');
    }
    if (target.role === 'SUPER_ADMIN') {
      fail('permission-denied', 'No puedes gestionar a un superadministrador.');
    }
  }
  if (targetUid === caller.uid) {
    fail('invalid-argument', 'No puedes cambiar tu propio estado aquí.');
  }

  await db().collection('users').doc(targetUid).update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
    ...(status === 'DISABLED'
      ? { disabledAt: FieldValue.serverTimestamp(), disabledReason: 'Desactivado por administrador' }
      : { disabledAt: null, disabledReason: null }),
  });

  await auth().updateUser(targetUid, { disabled: status === 'DISABLED' });

  await writeAudit({
    actor: caller,
    schoolId: target.schoolId,
    action: status === 'DISABLED' ? 'user.disable' : 'user.activate',
    entity: 'user',
    entityId: targetUid,
    changes: { before: { status: target.status }, after: { status } },
  });

  return { uid: targetUid, status };
});

// ============================================================================
// auditLog — registra una acción (solo backend; las reglas bloquean al cliente).
// ============================================================================
exports.auditLog = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  const { action, entity, entityId = null, changes = null, schoolId = null } = request.data || {};

  if (!action || !entity) {
    fail('invalid-argument', 'action y entity son obligatorios.');
  }

  // Los usuarios normales solo auditan dentro de su institución.
  const targetSchoolId = isSuperAdmin(caller) ? (schoolId || caller.schoolId) : caller.schoolId;
  if (!targetSchoolId) {
    fail('invalid-argument', 'No se pudo determinar la institución.');
  }

  await writeAudit({
    actor: caller,
    schoolId: targetSchoolId,
    action: String(action).slice(0, 120),
    entity: String(entity).slice(0, 80),
    entityId,
    changes,
    ip: request.rawRequest ? request.rawRequest.ip : null,
    userAgent: request.rawRequest ? request.rawRequest.headers['user-agent'] : null,
  });

  return { ok: true };
});

// ============================================================================
// createSchool — crea una institución (solo SUPER_ADMIN).
// ============================================================================
exports.createSchool = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  assertPermission(caller, 'schools:update');
  if (!isSuperAdmin(caller)) {
    fail('permission-denied', 'Solo el superadministrador puede crear instituciones.');
  }

  const { name, rnc, address, phone, email } = request.data || {};
  if (!name || !rnc || !email) {
    fail('invalid-argument', 'name, rnc y email son obligatorios.');
  }
  validateEmail(email);

  const schoolRef = db().collection('schools').doc();
  await schoolRef.set({
    name,
    rnc,
    address: address || {},
    phone: phone || null,
    email,
    logoUrl: null,
    academicConfig: { gradingScale: 100, periodsPerYear: 4 },
    financialConfig: { currency: 'DOP' },
    fiscalConfig: { ncfEnabled: false },
    subscription: { status: 'PENDING', plan: null, startDate: null, endDate: null },
    status: 'ACTIVE',
    timezone: 'America/Santo_Domingo',
    locale: 'es-DO',
    dateFormat: 'DD/MM/YYYY',
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAudit({
    actor: caller,
    schoolId: null, // acción global
    action: 'school.create',
    entity: 'school',
    entityId: schoolRef.id,
    changes: { after: { name, rnc, email } },
  });

  return { schoolId: schoolRef.id };
});

// ============================================================================
// seedSystemData — siembra el catálogo de permisos y los roles de sistema.
// Protegido con la clave `x-seed-key` (AXVERSE_SEED_KEY). Idempotente.
// ============================================================================
exports.seedSystemData = onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, x-seed-key');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  const expected = process.env.AXVERSE_SEED_KEY;
  const provided = req.headers['x-seed-key'];
  if (!expected || provided !== expected) {
    return res.status(401).json({ error: 'Clave de seed inválida.' });
  }

  try {
    // 1) Permisos
    const catalog = buildPermissionCatalog();
    const permBatch = db().batch();
    for (const perm of catalog) {
      permBatch.set(db().collection('permissions').doc(perm.key), perm, { merge: true });
    }
    await permBatch.commit();

    // 2) Roles de sistema (schoolId = null)
    const roleKeys = Object.keys(ROLE_DESCRIPTIONS);
    const roleBatch = db().batch();
    for (const key of roleKeys) {
      const permissions = rolePermissions(key);
      const roleRef = db().collection('roles').doc(key); // ID estable = clave
      roleBatch.set(roleRef, {
        key,
        name: ROLE_DESCRIPTIONS[key],
        description: '',
        schoolId: null,
        isSystem: true,
        permissions,
      }, { merge: true });
    }
    await roleBatch.commit();

    return res.status(200).json({
      ok: true,
      permissions: catalog.length,
      roles: roleKeys,
    });
  } catch (e) {
    console.error('seedSystemData error:', e);
    return res.status(500).json({ error: 'Error al sembrar el sistema.' });
  }
});

// ============================================================================
// FINANZAS — helper de emisión de factura (SECUENCIA + XML pre-asignados;
// las secuencias NCF/correlativo NO pueden anidarse dentro de una transacción).
// ============================================================================

function computeTotals(charges) {
  let taxableBase = 0;
  for (const charge of charges) {
    if (charge.conceptTaxable) taxableBase += charge.amount - (charge.paidAmount || 0);
  }
  const total = charges.reduce((acc, c) => acc + (c.amount - (c.paidAmount || 0)), 0);
  const subtotal = taxableBase > 0 ? total / (1 + VAT_RATE) : total;
  const tax = taxableBase > 0 ? total - subtotal : 0;
  return { subtotal, tax, total };
}

function buildInvoiceData({ schoolRef, caller, student, charges, invoiceType, receiver, invoiceNumber, ncf, eInvoiceRefId }) {
  const { subtotal, tax, total } = computeTotals(charges);
  return {
    number: invoiceNumber,
    studentId: student.id,
    studentName: `${student.firstName || ''} ${student.lastName || ''}`.trim(),
    chargeIds: charges.map((c) => c.id),
    lines: charges.map((c) => ({
      chargeId: c.id,
      conceptName: c.conceptName || null,
      amount: c.amount - (c.paidAmount || 0),
      taxable: !!c.conceptTaxable,
    })),
    receiver: receiver || null,
    subtotal: Math.round(subtotal * 100) / 100,
    tax: Math.round(tax * 100) / 100,
    total: Math.round(total * 100) / 100,
    status: 'ISSUED',
    electronic: !!ncf,
    ncf: ncf || null,
    eInvoiceId: eInvoiceRefId || null,
    issuedBy: caller.uid,
    issuedAt: FieldValue.serverTimestamp(),
  };
}

async function emitInvoice(tx, { schoolRef, school, caller, student, charges, invoiceType, receiver }) {
  // Secuencias (transacciones separadas) ANTES de la transacción principal.
  const invoiceNumber = await allocateInvoiceNumber(schoolRef.id);
  const useNcf = !!(school.fiscalConfig && school.fiscalConfig.ncfEnabled);
  const ncf = useNcf ? await allocateNcf(schoolRef.id, invoiceType || 'e32') : null;

  const invoiceRef = schoolRef.collection('invoices').doc();
  let eRef = null;
  if (useNcf) eRef = schoolRef.collection('electronicInvoices').doc();

  const invoiceData = buildInvoiceData({
    caller, student, charges, invoiceType, receiver,
    invoiceNumber, ncf,
    eInvoiceRefId: eRef ? eRef.id : null,
  });

  tx.set(invoiceRef, invoiceData);

  if (useNcf) {
    const issuedAt = new Date();
    const xml = buildEcfXml(
      { ...invoiceData, issuedAt: { toDate: () => issuedAt } },
      school,
      { ncf },
    );
    tx.set(eRef, {
      invoiceId: invoiceRef.id,
      invoiceNumber,
      ncf,
      status: 'PREPARADO',
      dgiiStatus: null,
      xml,
      issuedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  return { invoiceRef, invoiceData, ncf };
}

// ============================================================================
// registerPayment — registra un pago y aplica cargos ATÓMICAMENTE.
// data: { studentId, amount, method, reference?, paymentDate?,
//         allocations: [{chargeId, amount}], createInvoice?, invoiceType?, receiver? }
// ============================================================================
exports.registerPayment = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  assertPermission(caller, 'payments:create');

  const data = request.data || {};
  const { studentId, amount, method, reference, paymentDate, allocations, createInvoice, invoiceType, receiver } = data;

  if (!studentId) fail('invalid-argument', 'studentId es obligatorio.');
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    fail('invalid-argument', 'El monto del pago debe ser mayor que cero.');
  }
  if (!method) fail('invalid-argument', 'Selecciona el método de pago.');

  const schoolId = caller.schoolId;
  if (!schoolId) fail('failed-precondition', 'El usuario no pertenece a una institución.');
  const schoolRef = db().collection('schools').doc(schoolId);

  const studentSnap = await schoolRef.collection('students').doc(studentId).get();
  if (!studentSnap.exists) fail('not-found', 'Estudiante no encontrado.');
  const student = { id: studentSnap.id, ...studentSnap.data() };

  const allocList = Array.isArray(allocations) ? allocations.filter((a) => a && a.chargeId && Number(a.amount) > 0) : [];
  const allocSum = allocList.reduce((acc, a) => acc + Number(a.amount), 0);
  if (allocList.length === 0) fail('invalid-argument', 'Indica a qué cargos se aplica el pago.');
  if (Math.round(allocSum * 100) !== Math.round(Number(amount) * 100)) {
    fail('invalid-argument', 'La suma de las asignaciones debe ser igual al monto del pago.');
  }

  // Valida cargos antes de la transacción (lecturas + reglas de negocio).
  const chargeSnapshots = {};
  for (const alloc of allocList) {
    const snap = await schoolRef.collection('studentCharges').doc(alloc.chargeId).get();
    if (!snap.exists) fail('not-found', `El cargo ${alloc.chargeId} no existe.`);
    const charge = snap.data();
    if (charge.studentId !== studentId) {
      fail('invalid-argument', 'Un cargo del pago no pertenece al estudiante indicado.');
    }
    if (charge.status === 'PAID' || charge.status === 'WAIVED') {
      fail('failed-precondition', `El cargo "${charge.conceptName || alloc.chargeId}" ya está saldado.`);
    }
    const balance = Number(charge.amount || 0) - Number(charge.paidAmount || 0);
    if (Number(alloc.amount) > balance + 0.009) {
      fail('invalid-argument', `La asignación excede el saldo del cargo "${charge.conceptName || alloc.chargeId}".`);
    }
    chargeSnapshots[alloc.chargeId] = charge;
  }

  let paidCharges = [];
  const schoolSnap = await schoolRef.get();
  const school = schoolSnap.data();
  try {
    await db().runTransaction(async (tx) => {
      paidCharges = [];
      for (const alloc of allocList) {
        const chargeRef = schoolRef.collection('studentCharges').doc(alloc.chargeId);
        const charge = chargeSnapshots[alloc.chargeId];
        const newPaid = Math.round((Number(charge.paidAmount || 0) + Number(alloc.amount)) * 100) / 100;
        const total = Number(charge.amount || 0);
        const newStatus = newPaid >= total - 0.009 ? 'PAID' : 'PARTIAL';
        tx.update(chargeRef, {
          paidAmount: newPaid,
          status: newStatus,
          updatedAt: FieldValue.serverTimestamp(),
        });
        if (newStatus === 'PAID') paidCharges.push({ id: alloc.chargeId, ...charge });
      }

      const paymentRef = schoolRef.collection('payments').doc();
      tx.set(paymentRef, {
        studentId,
        studentName: `${student.firstName || ''} ${student.lastName || ''}`.trim(),
        amount: Math.round(Number(amount) * 100) / 100,
        method,
        reference: reference || null,
        chargeIds: allocList.map((a) => a.chargeId),
        invoiceId: null,
        paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
        status: 'APPLIED',
        recordedBy: caller.uid,
        recordedByEmail: caller.email,
        createdAt: FieldValue.serverTimestamp(),
      });

      if (createInvoice) {
        const paidNow = [];
        for (const alloc of allocList) {
          const charge = chargeSnapshots[alloc.chargeId];
          paidNow.push({ id: alloc.chargeId, ...charge, paidAmount: Number(charge.paidAmount || 0) });
        }
        const { invoiceRef } = await emitInvoice(tx, {
          schoolRef,
          school,
          caller,
          student,
          charges: paidNow,
          invoiceType,
          receiver,
        });
        tx.update(paymentRef, { invoiceId: invoiceRef.id });
      }
    });
  } catch (e) {
    fail('internal', 'No se pudo registrar el pago: ' + (e.message || e));
  }

  await writeAudit({
    actor: caller,
    schoolId,
    action: 'payment.register',
    entity: 'payment',
    entityId: studentId,
    changes: { after: { amount, method, charges: allocList.map((a) => a.chargeId), invoice: !!createInvoice } },
  });

  return { ok: true, applied: allocList.length };
});

// ============================================================================
// generateCharges — genera cargos masivos desde un concepto de cobro.
// data: { conceptId, dueDate, scope: 'ALL'|'GRADE'|'SECTION', gradeId?, sectionId? }
// ============================================================================
exports.generateCharges = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  assertPermission(caller, 'finance:manage');

  const { conceptId, dueDate, scope, gradeId, sectionId } = request.data || {};
  if (!conceptId) fail('invalid-argument', 'conceptId es obligatorio.');
  if (!dueDate) fail('invalid-argument', 'Indica la fecha de vencimiento.');

  const schoolId = caller.schoolId;
  if (!schoolId) fail('failed-precondition', 'El usuario no pertenece a una institución.');
  const schoolRef = db().collection('schools').doc(schoolId);

  const conceptSnap = await schoolRef.collection('feeConcepts').doc(conceptId).get();
  if (!conceptSnap.exists) fail('not-found', 'Concepto de cobro no encontrado.');
  const concept = conceptSnap.data();

  // Matrículas activas del año escolar activo.
  const yearSnap = await schoolRef.collection('academicYears').where('status', '==', 'ACTIVE').limit(1).get();
  if (yearSnap.empty) fail('failed-precondition', 'No hay un año escolar activo. Configúralo primero.');
  const yearId = yearSnap.docs[0].id;

  let enrollmentQuery = schoolRef.collection('enrollments')
    .where('academicYearId', '==', yearId)
    .where('status', '==', 'ENROLLED');
  if (scope === 'GRADE') {
    if (!gradeId) fail('invalid-argument', 'Indica el grado.');
    enrollmentQuery = enrollmentQuery.where('gradeId', '==', gradeId);
  } else if (scope === 'SECTION') {
    if (!sectionId) fail('invalid-argument', 'Indica la sección.');
    enrollmentQuery = enrollmentQuery.where('sectionId', '==', sectionId);
  }
  const enrollSnap = await enrollmentQuery.limit(500).get();

  const due = new Date(dueDate);
  const seen = new Set();
  const targets = [];
  for (const docEnroll of enrollSnap.docs) {
    const enr = docEnroll.data();
    if (seen.has(enr.studentId)) continue;
    seen.add(enr.studentId);
    targets.push(enr);
  }

  // Evita duplicados: cargos ya existentes del mismo concepto + estudiante.
  const existing = await schoolRef.collection('studentCharges')
    .where('feeConceptId', '==', conceptId)
    .where('dueDate', '==', due)
    .get();
  const existingStudents = new Set(existing.docs.map((d) => d.data().studentId));

  const toCreate = targets.filter((e) => !existingStudents.has(e.studentId));
  if (!toCreate.length) {
    return { created: 0, message: 'Todos los estudiantes ya tienen ese cargo para la fecha indicada.' };
  }

  const batch = db().batch();
  for (const enr of toCreate) {
    const ref = schoolRef.collection('studentCharges').doc();
    batch.set(ref, {
      studentId: enr.studentId,
      studentName: enr.studentName || null,
      feeConceptId: conceptId,
      conceptName: concept.name,
      conceptTaxable: !!concept.taxable,
      amount: Number(concept.amount || 0),
      paidAmount: 0,
      status: 'PENDING',
      dueDate: due,
      academicYearId: yearId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
    });
  }
  await batch.commit();

  await writeAudit({
    actor: caller,
    schoolId,
    action: 'charges.generate',
    entity: 'charge',
    entityId: conceptId,
    changes: { after: { concept: concept.name, scope: scope || 'ALL', count: toCreate.length } },
  });

  return { created: toCreate.length, skipped: targets.length - toCreate.length };
});

// ============================================================================
// submitEcf — envía un e-CF a la DGII (solo con integración configurada).
// Sin credenciales/firma configuradas la operación se rechaza: el comprobante
// permanece en PREPARADO. NUNCA se simula una respuesta fiscal.
// ============================================================================
exports.submitEcf = onCall(async (request) => {
  const caller = await requireCaller(request.auth);
  assertPermission(caller, 'invoices:manage');

  const { electronicInvoiceId } = request.data || {};
  if (!electronicInvoiceId) fail('invalid-argument', 'electronicInvoiceId es obligatorio.');

  const schoolId = caller.schoolId;
  if (!schoolId) fail('failed-precondition', 'El usuario no pertenece a una institución.');

  const eRef = db().collection('schools').doc(schoolId).collection('electronicInvoices').doc(electronicInvoiceId);
  const snap = await eRef.get();
  if (!snap.exists) fail('not-found', 'Comprobante electrónico no encontrado.');
  const eInvoice = snap.data();

  if (eInvoice.status === 'ACEPTADO') {
    return { status: 'ACEPTADO', message: 'El comprobante ya fue aceptado por la DGII.' };
  }

  if (!isDgiiConfigured()) {
    fail('failed-precondition',
      'La integración con la DGII no está configurada en este entorno. '
      + 'El comprobante permanece en PREPARADO. Configura AXVERSE_ECF_ENABLED, '
      + 'AXVERSE_ECF_ENDPOINT y el certificado digital en Cloud Functions.');
  }

  // --- Punto de integración real (requiere certificado .p12 + firma XAdES) ---
  // El XML firmado y el envío al servicio e-CF Recepción de la DGII se
  // implementan sobre los valores del entorno; jamás en el cliente.
  try {
    const { sendEcfToDgii } = require('./lib/dgii');
    const response = await sendEcfToDgii({
      xml: eInvoice.xml,
      ncf: eInvoice.ncf,
      endpoint: process.env.AXVERSE_ECF_ENDPOINT,
    });
    await eRef.update({
      status: response.accepted ? 'ACEPTADO' : 'RECHAZADO',
      dgiiStatus: response.rawStatus || null,
      dgiiMessage: response.message || null,
      submittedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await writeAudit({
      actor: caller,
      schoolId,
      action: 'ecf.submit',
      entity: 'electronicInvoice',
      entityId: electronicInvoiceId,
      changes: { after: { ncf: eInvoice.ncf, status: response.accepted ? 'ACEPTADO' : 'RECHAZADO' } },
    });
    return { status: response.accepted ? 'ACEPTADO' : 'RECHAZADO', message: response.message };
  } catch (e) {
    await eRef.update({
      status: 'ENVIADO',
      dgiiStatus: 'ERROR_ENVIO',
      dgiiMessage: String(e.message || e).slice(0, 500),
      submittedAt: FieldValue.serverTimestamp(),
    });
    fail('internal', 'Error al comunicar con la DGII: ' + (e.message || e));
  }
});
