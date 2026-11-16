/* Servicio académico compartido: años escolares, grados, secciones, asignaturas, docentes. */
import {
  where,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { createRepo } from './repository.js';

export const yearsRepo = createRepo('academicYears');
export const gradesRepo = createRepo('grades');
export const sectionsRepo = createRepo('sections');
export const subjectsRepo = createRepo('subjects');
export const teachersRepo = createRepo('teachers');
export const studentsRepo = createRepo('students');
export const guardiansRepo = createRepo('guardians');
export const enrollmentsRepo = createRepo('enrollments');
export const feeConceptsRepo = createRepo('feeConcepts');
export const chargesRepo = createRepo('studentCharges');
export const invoicesRepo = createRepo('invoices');
export const eInvoicesRepo = createRepo('electronicInvoices');

export async function listYears(schoolId) {
  return yearsRepo.list(schoolId, { filters: [], orderBy: 'startDate', orderDir: 'desc' });
}

export async function listGrades(schoolId) {
  const rows = await gradesRepo.list(schoolId, { orderBy: 'order', orderDir: 'asc' });
  return rows.sort((a, b) => (a.order || 0) - (b.order || 0));
}

export async function listSections(schoolId) {
  return sectionsRepo.list(schoolId, { orderBy: 'name', orderDir: 'asc' });
}

export async function listSubjects(schoolId) {
  return subjectsRepo.list(schoolId, { orderBy: 'name', orderDir: 'asc' });
}

export async function listTeachers(schoolId) {
  return teachersRepo.list(schoolId, { orderBy: 'lastName', orderDir: 'asc' });
}

export async function listStudents(schoolId, status = null) {
  const filters = status ? [where('status', '==', status)] : [];
  return studentsRepo.list(schoolId, { filters, orderBy: 'lastName', orderDir: 'asc', max: 300 });
}

export async function listEnrollments(schoolId, studentId) {
  return enrollmentsRepo.list(schoolId, {
    filters: [where('studentId', '==', studentId)],
    orderBy: 'enrollmentDate',
    orderDir: 'desc',
  });
}

/* Año escolar activo (o el más reciente). */
export async function getActiveYear(schoolId) {
  try {
    const rows = await yearsRepo.list(schoolId, { filters: [where('status', '==', 'ACTIVE')], orderBy: 'startDate', orderDir: 'desc', max: 1 });
    if (rows.length) return rows[0];
  } catch (e) { /* índice faltante en dev */ }
  const all = await listYears(schoolId);
  return all.length ? all[0] : null;
}
