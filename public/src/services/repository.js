/* Repositorio genérico para subcolecciones institucionales.
   Todas las consultas quedan aisladas bajo schools/{schoolId}/{sub}. */
import { db } from '../config/firebase.js';
import {
  doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, orderBy, limit, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { AppError } from '../core/errors.js';

export function createRepo(subcollection) {
  function schoolCol(schoolId) {
    if (!schoolId) throw new AppError('failed-precondition', 'No hay institución activa en la sesión.');
    return collection(db, 'schools', schoolId, subcollection);
  }

  return {
    async get(schoolId, id) {
      const snap = await getDoc(doc(schoolCol(schoolId), id));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    },

    async list(schoolId, { filters = [], orderBy: orderField = 'createdAt', orderDir = 'desc', max = 200 } = {}) {
      const constraints = [...filters];
      if (orderField) constraints.push(orderBy(orderField, orderDir));
      constraints.push(limit(max));
      const snap = await getDocs(query(schoolCol(schoolId), ...constraints));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async add(schoolId, data) {
      const payload = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(schoolCol(schoolId), payload);
      return ref.id;
    },

    async update(schoolId, id, data) {
      await updateDoc(doc(schoolCol(schoolId), id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    },

    async remove(schoolId, id) {
      await deleteDoc(doc(schoolCol(schoolId), id));
    },
  };
}
