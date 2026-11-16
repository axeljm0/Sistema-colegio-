# Modelo de Datos — Axverse School Management System

Firestore es una base **NoSQL documental**. El modelo está orientado a **patrones
de acceso** (cómo se lee), no a normalización SQL. Reglas de diseño:

- **Aislamiento por ruta**: los datos de una institución viven bajo
  `schools/{schoolId}/...`.
- **IDs**: Firestore autogenera IDs opacos para entidades de negocio; los
  `users/{uid}` usan el UID de Firebase Auth (unión Auth↔Firestore).
- **Referencias**: los documentos se relacionan por **IDs** (no por `DocumentReference`
  nativas) para mantener consultas simples y evitar joins.
- **Denormalización controlada**: solo donde evita lecturas extra (ej. permisos
  en el usuario). La fuente de verdad se indica por campo.

> Convenciones de tipo: `string`, `number`, `bool`, `timestamp`, `map`, `array<string>`.
> **Obligatorio** = sin este campo el documento es inválido. **Opcional** = puede omitirse.

---

## 1. Colecciones raíz (plataforma)

### `schools/{schoolId}` — Institución (tenant)
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `name` | string | ✅ | Nombre institucional |
| `rnc` | string | ✅ | RNC (Registro Nacional de Contribuyentes, RD) |
| `address` | map | ✅ | `{ line1, city, province, postalCode }` |
| `phone` | string | ✅ | Teléfono institucional |
| `email` | string | ✅ | Correo institucional |
| `logoUrl` | string | ⬜ | URL de Storage (`schools/{id}/logos/...`) |
| `academicConfig` | map | ⬜ | `{ gradingScale, attendanceScale, periodsPerYear }` |
| `financialConfig` | map | ⬜ | `{ currency: 'DOP', lateFee, defaultTerms }` |
| `fiscalConfig` | map | ⬜ | `{ ncfEnabled, ncfPrefix, taxId }` |
| `subscription` | map | ✅ | `{ status, plan, startDate, endDate }` |
| `status` | string | ✅ | `ACTIVE \| SUSPENDED \| PENDING \| CANCELLED` |
| `timezone` | string | ✅ | `America/Santo_Domingo` |
| `locale` | string | ✅ | `es-DO` |
| `dateFormat` | string | ✅ | `DD/MM/YYYY` |
| `createdAt` / `updatedAt` | timestamp | ✅ | Metadatos |
| `createdBy` | string | ⬜ | UID del súper admin que la creó |

**Estados**: `PENDING` → `ACTIVE` → `SUSPENDED`/`CANCELLED`.

### `users/{uid}` — Usuario
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `uid` | string | ✅ | = Auth UID |
| `email` | string | ✅ | Correo (clave de acceso) |
| `displayName` | string | ✅ | Nombre visible |
| `phone` | string | ⬜ | Teléfono |
| `avatarUrl` | string | ⬜ | Avatar |
| `schoolId` | string/null | ✅ | Institución (`null` en SUPER_ADMIN) |
| `roleId` | string | ✅ | ID del rol |
| `role` | string | ✅ | Clave denormalizada (ej. `TEACHER`) |
| `permissions` | array<string> | ✅ | Permisos efectivos denormalizados |
| `status` | string | ✅ | `ACTIVE \| INVITED \| DISABLED` |
| `preferredLanguage` | string | ⬜ | `es` |
| `createdAt` / `updatedAt` | timestamp | ✅ | Metadatos |
| `lastLoginAt` | timestamp | ⬜ | Último acceso |
| `invitedBy` | string | ⬜ | UID de quien invitó |
| `disabledAt` / `disabledReason` | — | ⬜ | Al desactivar |

**Seguridad**: escritura solo backend. El propio usuario puede editar
`displayName`, `phone`, `avatarUrl`, `preferredLanguage`.

### `roles/{roleId}` — Rol
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `key` | string | ✅ | Clave única (ej. `SCHOOL_ADMIN`) |
| `name` | string | ✅ | Nombre legible |
| `description` | string | ⬜ | |
| `schoolId` | string/null | ✅ | `null` = rol de sistema |
| `isSystem` | bool | ✅ | `true` para roles de sistema |
| `permissions` | array<string> | ✅ | Permisos del rol |

### `permissions/{key}` — Catálogo de permisos
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `key` | string | ✅ | `modulo:accion` |
| `module` | string | ✅ | Módulo |
| `action` | string | ✅ | Acción |
| `description` | string | ⬜ | |

### `auditLogs/{id}` — Auditoría global (solo súper admin)
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `actorUid` / `actorEmail` | string | ✅ | Quién |
| `schoolId` | string/null | ⬜ | `null` en acciones globales |
| `action` | string | ✅ | Verbo (ej. `school.create`) |
| `entity` | string | ✅ | Entidad (ej. `school`) |
| `entityId` | string | ⬜ | ID del documento afectado |
| `changes` | map | ⬜ | `{ before, after }` (datos relevantes) |
| `ip` | string | ⬜ | IP de origen |
| `userAgent` | string | ⬜ | |
| `createdAt` | timestamp | ✅ | `serverTimestamp` |

---

## 2. Subcolecciones institucionales

> Todas bajo `schools/{schoolId}/...`. Patrón común: `createdAt`, `updatedAt`,
> `createdBy` (timestamps + UID). Se listan solo los campos específicos.

### `students/{studentId}`
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `firstName` / `lastName` | string | ✅ | Nombres y apellidos |
| `birthDate` | timestamp | ✅ | (dato de menor — protegido) |
| `gender` | string | ⬜ | |
| `nationalId` | string | ⬜ | Cédula/acta de nacimiento |
| `userId` | string | ⬜ | UID del usuario del portal del estudiante |
| `guardianIds` | array<string> | ✅ | IDs de `guardians` (propiedad) |
| `status` | string | ✅ | `ACTIVE \| INACTIVE \| GRADUATED \| TRANSFERRED` |
| `admissionDate` | timestamp | ⬜ | |
| `photoUrl` | string | ⬜ | |

**Propiedad**: `isSelfStudent` (userId == uid) y `isGuardianOf` (guardianIds).

### `guardians/{guardianId}`
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `firstName` / `lastName` | string | ✅ | |
| `email` | string | ⬜ | |
| `phone` | string | ⬜ | |
| `nationalId` | string | ⬜ | Cédula |
| `userId` | string | ⬜ | UID del usuario del portal |
| `relationship` | string | ⬜ | `MADRE \| PADRE \| TUTOR` |

### `enrollments/{enrollmentId}`
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `studentId` | string | ✅ | Ref. `students` |
| `academicYearId` | string | ✅ | Ref. `academicYears` |
| `gradeId` | string | ✅ | Ref. `grades` |
| `sectionId` | string | ✅ | Ref. `sections` |
| `status` | string | ✅ | `ENROLLED \| WITHDRAWN \| PROMOTED` |
| `enrollmentDate` | timestamp | ✅ | |

### `teachers/{teacherId}`
| Campo | Tipo | Oblig. | Descripción |
|-------|------|--------|-------------|
| `firstName` / `lastName` | string | ✅ | |
| `userId` | string | ⬜ | UID del docente |
| `email` / `phone` | string | ⬜ | |
| `status` | string | ✅ | `ACTIVE \| INACTIVE` |

### `staff/{staffId}`
Igual que `teachers`, con `position` (cargo).

### Académico
- **`academicYears/{id}`**: `name`, `startDate`, `endDate`, `status`.
- **`periods/{id}`**: `academicYearId`, `name`, `startDate`, `endDate`, `type`.
- **`grades/{id}`**: `name` (ej. "1ro de Primaria"), `level`, `order`.
- **`sections/{id}`**: `gradeId`, `name`, `capacity`, `academicYearId`.
- **`subjects/{id}`**: `gradeId`, `name`, `code`.
- **`teacherAssignments/{id}`**: `teacherUserId`, `sectionId`, `subjectId`, `academicYearId`. ID compuesto `{sectionId}_{teacherUserId}` (ver reglas).
- **`schedules/{id}`**: `sectionId`, `subjectId`, `teacherUserId`, `dayOfWeek`, `startTime`, `endTime`, `room`.

### Asistencia y evaluación
- **`attendance/{id}`**: `studentId`, `sectionId`, `date`, `status` (`PRESENT \| ABSENT \| LATE \| EXCUSED`), `teacherUserId`, `recordedAt`.
- **`evaluations/{id}`**: `sectionId`, `subjectId`, `periodId`, `type`, `title`, `weight`, `date`.
- **`gradesRecords/{id}`**: `studentId`, `sectionId`, `subjectId`, `evaluationId`, `periodId`, `grade`, `teacherUserId`, `recordedAt`.

### Finanzas (sensibles)
- **`feeConcepts/{id}`**: `name`, `code`, `amount`, `frequency`, `taxable`, `academicYearId`.
- **`studentCharges/{id}`**: `studentId`, `feeConceptId`, `amount`, `dueDate`, `status` (`PENDING \| PARTIAL \| PAID \| WAIVED`), `periodId`.
- **`payments/{id}`**: `studentId`, `chargeIds`, `invoiceId`, `amount`, `method`, `reference`, `paymentDate`, `status` (`APPLIED \| VOID \| REFUNDED`), `recordedBy`. **Inmutable** (`delete: if false`).
- **`invoices/{id}`**: `studentId`, `chargeIds`, `subtotal`, `tax`, `total`, `status`, `issuedAt`, `dueDate`.
- **`electronicInvoices/{id}`**: `invoiceId`, `ncf` (comprobante fiscal), `status`, `dgiiStatus`, `signedXmlUrl`, `issuedAt`.
- **`creditNotes/{id}`**: `invoiceId`, `studentId`, `amount`, `reason`, `issuedAt`.

### Documentos y comunicación
- **`documents/{id}`**: `title`, `category` (`EXPEDIENTE \| ACTA \| REPORTE \| ...`), `studentId` (opcional), `filePath` (Storage), `mimeType`, `size`, `visibility`.
- **`announcements/{id}`**: `title`, `body`, `audience` (`ALL \| STAFF \| PARENTS \| STUDENTS`), `authorUid`, `publishedAt`, `expiresAt`.
- **`notifications/{id}`**: `userId` (destinatario), `type`, `title`, `body`, `read`, `createdAt`.
- **`auditLogs/{id}`**: mismo esquema que el global, con `schoolId` implícito por ruta.

---

## 3. Relaciones (patrón de acceso)

| Relación | Cómo se modela | Lectura |
|----------|----------------|---------|
| Usuario → Institución | `users.schoolId` | Consulta `users where schoolId == X` |
| Usuario → Rol | `users.roleId` (+ `role`, `permissions`) | `get(roles/{roleId})` |
| Institución → todo | ruta `schools/{schoolId}/...` | Consulta de subcolección |
| Estudiante → Tutores | `students.guardianIds[]` | `where guardianIds array-contains uid` (o reglas de propiedad) |
| Matrícula → Estudiante/Grado/Sección | IDs | `enrollments where studentId == X` |
| Docente → Sección | `teacherAssignments` (ID compuesto) | `get(teacherAssignments/{sectionId}_{uid})` |
| Calificación/Asistencia → Estudiante | `studentId` | `where studentId == X` (propiedad tutor/estudiante) |

## 4. Estados (enumeraciones)

- **Institución**: `PENDING`, `ACTIVE`, `SUSPENDED`, `CANCELLED`.
- **Usuario**: `ACTIVE`, `INVITED`, `DISABLED`.
- **Estudiante**: `ACTIVE`, `INACTIVE`, `GRADUATED`, `TRANSFERRED`.
- **Matrícula**: `ENROLLED`, `WITHDRAWN`, `PROMOTED`.
- **Cargo**: `PENDING`, `PARTIAL`, `PAID`, `WAIVED`.
- **Pago**: `APPLIED`, `VOID`, `REFUNDED`.
- **Asistencia**: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`.

## 5. Índices compuestos

Definidos en `firestore.indexes.json`. Los principales:
- `users(schoolId, status)`, `users(schoolId, role)` — listado de usuarios.
- `auditLogs(entity, createdAt DESC)`, `auditLogs(actorUid, createdAt DESC)`.
- `students(status, lastName, firstName)`, `payments(status, paymentDate DESC)`,
  `enrollments(academicYearId, studentId)`.

> El **emulador** no aplica índices compuestos estrictamente; en producción
> `firebase deploy --only firestore:indexes` los crea.

## 6. Estrategia de consultas y paginación

1. **Siempre scoped por tenant**: toda consulta parte de
   `collection(db, 'schools', schoolId, '...')` o filtra `schoolId`.
2. **Paginación por cursor** (`startAfter` con `limit`), nunca `offset`:
   - Documentos ordenados por un campo estable (ej. `createdAt` o `lastName`).
   - El último documento de la página es el cursor de la siguiente.
3. **N+1 evitado**: se denormalizan `role`/`permissions` en el usuario y se usan
   IDs en lugar de referencias para evitar joins masivos.
4. **Lecturas acotadas**: límites por página (ej. 25) y `where` con estados.

## 7. Restricciones de integridad

- Un `users` solo puede pertenecer a una institución (`schoolId` único).
- `payments` y `auditLogs` son **append-only** / inmutables vía cliente.
- Un `student` no puede tener `guardianIds` que no existan en `guardians` (validación en servicio/backend).
- `electronicInvoices` no se crean a mano: requieren integración fiscal (fase futura, no simulada).
