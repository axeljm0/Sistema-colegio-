/* Sesión: usuario autenticado + perfil + institución + permisos. */
import { auth, db } from '../config/firebase.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { signOut } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { AppError } from './errors.js';

const state = {
  user: null,      // FirebaseUser
  profile: null,   // documento users/{uid}
  school: null,    // documento schools/{schoolId}
  loading: true,
  ready: null,     // Promise que resuelve al cargar perfil
};

async function loadProfile(firebaseUser) {
  state.user = firebaseUser;
  if (!firebaseUser) {
    state.profile = null;
    state.school = null;
    return;
  }
  const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
  if (!snap.exists()) {
    await signOut(auth);
    throw new AppError('failed-precondition', 'Tu cuenta no tiene perfil en el sistema. Contacta al administrador.');
  }
  const profile = snap.data();
  if (profile.status && profile.status !== 'ACTIVE') {
    await signOut(auth);
    throw new AppError('user-disabled', 'Tu cuenta no está activa. Contacta al administrador.');
  }
  state.profile = profile;
  if (profile.schoolId) {
    const schoolSnap = await getDoc(doc(db, 'schools', profile.schoolId));
    state.school = schoolSnap.exists() ? { id: profile.schoolId, ...schoolSnap.data() } : null;
  }
}

/* Resuelve la sesión completa una vez (usado por dashboard.html). */
export function initSession() {
  if (state.ready) return state.ready;
  state.ready = (async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return null;
    try {
      await loadProfile(firebaseUser);
      state.loading = false;
      return state;
    } catch (e) {
      state.loading = false;
      throw e;
    }
  })();
  return state.ready;
}

export function signOutUser() {
  return signOut(auth);
}

export function currentUser() { return state.user; }
export function profile() { return state.profile; }
export function school() { return state.school; }
export function schoolId() { return state.profile ? state.profile.schoolId : null; }
export function isSuperAdmin() { return state.profile && state.profile.role === 'SUPER_ADMIN'; }

export function can(permission) {
  if (!state.profile) return false;
  const perms = state.profile.permissions || [];
  return perms.includes('*') || perms.includes(permission);
}

export function canAny(list) { return list.some((p) => can(p)); }
