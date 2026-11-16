/* Servicio de institución (school) y auditoría. */
import { db, functions } from '../config/firebase.js';
import {
  doc, getDoc, updateDoc, serverTimestamp, collection, getDocs, orderBy, limit, query,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
import { mapFirebaseError } from '../core/errors.js';

export async function getSchool(schoolId) {
  if (!schoolId) return null;
  const snap = await getDoc(doc(db, 'schools', schoolId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/* Solo campos permitidos por las reglas (settings:manage). */
export async function updateSchoolSettings(schoolId, data) {
  const allowed = ['name', 'address', 'phone', 'email', 'logoUrl', 'academicConfig', 'financialConfig', 'fiscalConfig'];
  const payload = {};
  for (const key of allowed) {
    if (key in data) payload[key] = data[key];
  }
  payload.updatedAt = serverTimestamp();
  try {
    await updateDoc(doc(db, 'schools', schoolId), payload);
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function createSchool(data) {
  try {
    const fn = httpsCallable(functions, 'createSchool');
    const result = await fn(data);
    return result.data;
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

/* Registro de auditoría: siempre vía backend (callable) para identidad real. */
export async function audit(action, entity, entityId = null, changes = null) {
  try {
    const fn = httpsCallable(functions, 'auditLog');
    await fn({ action, entity, entityId, changes });
  } catch (err) {
    console.warn('auditoría no registrada:', err && err.message);
  }
}

export async function listAuditLogs(schoolId, { max = 50 } = {}) {
  const col = schoolId
    ? collection(db, 'schools', schoolId, 'auditLogs')
    : collection(db, 'auditLogs');
  const snap = await getDocs(query(col, orderBy('createdAt', 'desc'), limit(max)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
