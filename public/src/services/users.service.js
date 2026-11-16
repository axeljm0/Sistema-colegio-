/* Servicio de usuarios: invitaciones (backend), estado y perfil. */
import { db, functions } from '../config/firebase.js';
import {
  collection, doc, getDoc, getDocs, query, where, orderBy, limit, updateDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
import { sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { auth } from '../config/firebase.js';
import { mapFirebaseError } from '../core/errors.js';

const callable = (name) => httpsCallable(functions, name);

export async function listUsers(schoolId, { max = 200 } = {}) {
  const constraints = [orderBy('createdAt', 'desc'), limit(max)];
  if (schoolId) constraints.push(where('schoolId', '==', schoolId));
  const snap = await getDocs(query(collection(db, 'users'), ...constraints));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getUser(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function updateUserProfile(uid, data) {
  await updateDoc(doc(db, 'users', uid), {
    displayName: data.displayName,
    phone: data.phone || null,
    updatedAt: serverTimestamp(),
  });
}

/* Crea el Auth user + documento + claims desde Cloud Functions. */
export async function inviteUser({ email, displayName, roleKey }) {
  try {
    const fn = callable('inviteUser');
    const result = await fn({ email: email.trim(), displayName: displayName.trim(), roleKey });
    return result.data;
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function setUserStatus(targetUid, status) {
  try {
    const fn = callable('setUserStatus');
    await fn({ targetUid, status });
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

/* Enlace de activación: restablecimiento de contraseña nativo de Firebase. */
export async function sendActivationLink(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function listSystemRoles() {
  const snap = await getDocs(collection(db, 'roles'));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => r.schoolId == null && r.key && r.key !== 'SUPER_ADMIN' && r.key !== 'GUARDIAN' && r.key !== 'STUDENT');
}
