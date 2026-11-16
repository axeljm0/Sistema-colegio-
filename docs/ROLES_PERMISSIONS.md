# Roles y Permisos — Axverse School Management System

Sistema **RBAC** granular. Un *rol* es un conjunto de *permisos* `modulo:accion`.
Los permisos se denormalizan en el documento `users/{uid}` para que las
Security Rules los verifiquen con una única lectura.

## 1. Roles del sistema

| Rol | Ámbito | Descripción |
|-----|--------|-------------|
| `SUPER_ADMIN` | Global | Control total de la plataforma (todas las instituciones). `schoolId = null`. |
| `SCHOOL_ADMIN` | Institución | Administra usuarios, configuración y todos los módulos de su colegio. |
| `DIRECTOR` | Institución | Supervisión académica y reportes. |
| `SECRETARY` | Institución | Matrícula, estudiantes, tutores, asistencia, documentos. |
| `ACCOUNTANT` | Institución | Finanzas, cobros, pagos, facturación. |
| `TEACHER` | Institución | Sus secciones: asistencia, calificaciones. |
| `GUARDIAN` | Institución | Portal del tutor: datos de sus hijos. |
| `STUDENT` | Institución | Portal del estudiante: datos propios. |

Los roles `SUPER_ADMIN`, `SCHOOL_ADMIN`, `DIRECTOR`, `SECRETARY`,
`ACCOUNTANT`, `TEACHER`, `GUARDIAN` y `STUDENT` son **roles de sistema**
(`schoolId = null`, `isSystem = true`). Pueden existir roles **personalizados**
por institución (`schoolId` definido).

## 2. Catálogo de permisos

Los permisos con `*` son comodín (`permissions: ['*']` = todos).

### Núcleo / plataforma
| Permiso | Operación |
|---------|-----------|
| `schools:read` | Ver datos de la institución |
| `schools:update` | Actualizar identidad/suscripción (solo súper admin) |
| `settings:read` | Ver configuración |
| `settings:manage` | Editar configuración |
| `users:read` | Listar/ver usuarios |
| `users:create` | Invitar/crear usuarios |
| `users:update` | Editar usuarios |
| `users:disable` | Desactivar cuentas |
| `roles:read` | Ver roles |
| `roles:manage` | Crear/editar roles personalizados |
| `audit:read` | Leer auditoría |
| `reports:read` | Ver reportes |

### Académico
| Permiso | Operación |
|---------|-----------|
| `students:read/create/update/delete` | Expediente del estudiante |
| `guardians:read/create/update/delete` | Tutores |
| `enrollments:read/create/update/delete` | Matrículas |
| `teachers:read/create/update/delete` | Docentes |
| `staff:read/create/update/delete` | Personal |
| `academic:read` / `academic:manage` | Años, períodos, grados, secciones, materias |
| `schedules:read` / `schedules:manage` | Horarios |
| `attendance:read` / `attendance:write` | Asistencia |
| `evaluations:read` / `evaluations:manage` | Evaluaciones |
| `grades:read` / `grades:write` | Calificaciones |

### Finanzas
| Permiso | Operación |
|---------|-----------|
| `finance:read` / `finance:manage` | Conceptos de cobro y cargos |
| `payments:read` / `payments:create` | Pagos |
| `invoices:read` / `invoices:manage` | Facturas, comprobantes fiscales, notas de crédito |

### Comunicación y documentos
| Permiso | Operación |
|---------|-----------|
| `documents:read/upload/delete` | Documentos y expedientes |
| `announcements:read/create/manage` | Anuncios |
| `notifications:read/send` | Notificaciones |

## 3. Asignación rol → permisos

### SUPER_ADMIN
`['*']` — acceso global.

### SCHOOL_ADMIN
```
schools:read, settings:read, settings:manage,
users:read, users:create, users:update, users:disable, roles:read,
students:*, guardians:*, enrollments:*, teachers:*, staff:*,
academic:*, schedules:*, attendance:*, evaluations:*, grades:*,
finance:*, payments:*, invoices:*, documents:*,
announcements:*, notifications:*, audit:read, reports:read
```

### DIRECTOR
```
schools:read, settings:read, users:read,
students:read, guardians:read, enrollments:read, teachers:read, staff:read,
academic:read, schedules:read, attendance:read, evaluations:read, grades:read,
reports:read, documents:read, announcements:create, announcements:manage,
notifications:send, audit:read
```

### SECRETARY
```
schools:read, settings:read, users:read,
students:*, guardians:*, enrollments:*, attendance:read, attendance:write,
documents:*, announcements:*, notifications:send, schedules:read, reports:read
```

### ACCOUNTANT
```
schools:read, settings:read, users:read,
finance:*, payments:*, invoices:*,
students:read, guardians:read, enrollments:read,
reports:read, documents:read, notifications:send
```

### TEACHER
```
schools:read, attendance:read, attendance:write, grades:read, grades:write,
evaluations:read, students:read, schedules:read,
announcements:read, documents:read, notifications:read
```

### GUARDIAN
```
schools:read, announcements:read, notifications:read
```
> El tutor además accede a los **datos de sus hijos** mediante reglas de
> propiedad (`guardianIds`), no por permisos globales.

### STUDENT
```
schools:read, announcements:read, notifications:read
```
> El estudiante accede a sus **propios** datos mediante `userId` en `students`.

## 4. Seguridad del RBAC

- Las **Security Rules** verifican `hasPermission(perm)` leyendo
  `users/{uid}.permissions`.
- La **escritura** de `role`, `roleId`, `permissions` y `status` está **vetada**
  al cliente (`allow write: if false`); solo el backend (Admin SDK) las cambia.
- La Cloud Function `inviteUser` **impide la escalada**: no se puede asignar un
  rol cuyos permisos no posea el asignador (salvo `SUPER_ADMIN`).
- El **catálogo** vive en `permissions/{permiso}` y los roles en `roles/{rol}`;
  ambos solo lectura para el cliente y sembrados por `seedSystemData`.
