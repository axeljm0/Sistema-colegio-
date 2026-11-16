'use strict';

const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');

const db = () => admin.firestore();
const auth = () => admin.auth();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(code, message) {
  throw new HttpsError(code, message);
}

function validateEmail(email) {
  if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
    fail('invalid-argument', 'Correo electrónico inválido.');
  }
}

/**
 * Carga el documento del usuario que invoca la función y valida su identidad.
 * Devuelve { uid, email, doc, schoolId, role, permissions }.
 */
async function requireCaller(requestAuth) {
  if (!requestAuth || !requestAuth.uid) {
    fail('unauthenticated', 'No autenticado.');
  }
  const uid = requestAuth.uid;
  let snap;
  try {
    snap = await db().collection('users').doc(uid).get();
  } catch (e) {
    fail('internal', 'Error al leer el usuario.');
  }
  if (!snap.exists) {
    fail('failed-precondition', 'El usuario no tiene perfil en el sistema.');
  }
  const doc = snap.data();
  if (doc.status !== 'ACTIVE') {
    fail('permission-denied', 'La cuenta no está activa.');
  }
  return {
    uid,
    email: doc.email || null,
    doc,
    schoolId: doc.schoolId || null,
    role: doc.role || null,
    permissions: doc.permissions || [],
  };
}

function isSuperAdmin(caller) {
  return caller.role === 'SUPER_ADMIN';
}

function assertPermission(caller, permission) {
  if (isSuperAdmin(caller)) return;
  if (!caller.permissions.includes('*') && !caller.permissions.includes(permission)) {
    fail('permission-denied', `Permiso insuficiente: ${permission}`);
  }
}

/**
 * Impide la escalada de privilegios: el asignador no puede otorgar un rol con
 * permisos que él mismo no posee (salvo SUPER_ADMIN).
 */
function preventEscalation(caller, targetPermissions) {
  if (isSuperAdmin(caller)) return;
  if (targetPermissions.includes('*')) {
    fail('permission-denied', 'No puedes asignar un rol con permisos globales.');
  }
  const owned = new Set(caller.permissions);
  for (const p of targetPermissions) {
    if (!owned.has(p)) {
      fail('permission-denied', `No puedes otorgar el permiso que no posees: ${p}`);
    }
  }
}

/**
 * Busca un rol por clave, priorizando el rol de sistema y luego el de la
 * institución objetivo.
 */
async function loadRoleByKey(roleKey, targetSchoolId) {
  if (typeof roleKey !== 'string' || !roleKey) {
    fail('invalid-argument', 'Rol inválido.');
  }
  const snap = await db()
    .collection('roles')
    .where('key', '==', roleKey)
    .get();
  if (snap.empty) {
    fail('not-found', `El rol "${roleKey}" no existe.`);
  }
  const system = snap.docs.find((d) => d.data().schoolId == null);
  const local = snap.docs.find((d) => d.data().schoolId === targetSchoolId);
  const roleDoc = system || local;
  if (!roleDoc) {
    fail('permission-denied', 'El rol no está disponible para esta institución.');
  }
  return { id: roleDoc.id, ...roleDoc.data() };
}

/**
 * Escribe una entrada de auditoría (solo backend). Si schoolId es null, escribe
 * en la colección global `auditLogs`; si no, en `schools/{schoolId}/auditLogs`.
 */
async function writeAudit({ actor, schoolId, action, entity, entityId = null, changes = null, ip = null, userAgent = null }) {
  const entry = {
    actorUid: actor.uid || null,
    actorEmail: actor.email || null,
    schoolId: schoolId || null,
    action,
    entity,
    entityId,
    changes,
    ip,
    userAgent,
    createdAt: FieldValue.serverTimestamp(),
  };
  const target = schoolId
    ? db().collection('schools').doc(schoolId).collection('auditLogs')
    : db().collection('auditLogs');
  await target.add(entry);
}

module.exports = {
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
};
