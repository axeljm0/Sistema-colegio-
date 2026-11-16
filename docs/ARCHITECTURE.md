# Arquitectura — Axverse School Management System

> Fase 1 · Fundamentos (arquitectura, infraestructura, seguridad, multi-tenant).
> Desarrollado por **Axverse Technologies**.

## 1. Visión general

Plataforma SaaS **multi-tenant** para la gestión de instituciones educativas.
Un único despliegue de Firebase sirve a múltiples centros (colegios), cada uno
con su propio conjunto de usuarios y datos, **aislados por diseño**.

| Capa | Tecnología |
|------|-----------|
| Frontend | HTML5 + CSS3 + JavaScript ES6+ (ES Modules), sin framework |
| Autenticación | Firebase Authentication |
| Base de datos | Cloud Firestore |
| Archivos | Firebase Storage |
| Backend | Cloud Functions for Firebase (Node.js 20) |
| Hosting | Firebase Hosting |
| Desarrollo | Firebase Emulator Suite + npm |

## 2. Principios de diseño

1. **Aislamiento por ruta**: todos los datos institucionales viven bajo
   `schools/{schoolId}/...`. Las Security Rules usan la ruta como frontera de
   seguridad, haciendo imposible el acceso cruzado entre instituciones.
2. **El backend es la única fuente de confianza para privilegios**: la creación
   de usuarios, la asignación de roles y la auditoría se realizan con Cloud
   Functions (Admin SDK), que no pasa por las reglas del cliente.
3. **RBAC granular**: permisos `modulo:accion` almacenados en el documento del
   usuario (denormalizados) y en el rol de referencia.
4. **Defensa en profundidad**: validación en cliente (UX) + Security Rules
   (servidor) + Cloud Functions (lógica de negocio). El cliente **nunca** es
   la fuente de seguridad.
5. **Sin secretos en cliente**: solo la configuración pública del SDK web.

## 3. Estructura del proyecto

```
school-management-system/
├── public/                     # Raíz de Firebase Hosting (deploy)
│   ├── index.html              # Redirige a dashboard o login
│   ├── login.html              # Inicio de sesión
│   ├── dashboard.html          # Shell de la aplicación (hash-router)
│   ├── 404.html
│   ├── firebase-config.js      # Config SDK web (gitignored; ver ejemplo)
│   ├── firebase-config.example.js
│   ├── assets/
│   │   ├── css/                # Design system (variables, base, componentes, layout)
│   │   ├── js/                 # Puntos de entrada por página (módulos ES)
│   │   ├── icons/              # Iconos SVG
│   │   └── images/             # Imágenes/logo
│   ├── pages/                  # Módulos funcionales (estudiantes, finanzas, …)
│   └── src/
│       ├── config/             # Inicialización Firebase + emuladores
│       ├── core/               # router, sesión, eventos, errores, dom, constantes
│       ├── services/           # auth, firestore, storage, usuarios, escuelas, permisos, auditoría, notificaciones
│       ├── repositories/       # Acceso a datos (mapeo colección ↔ entidad)
│       ├── components/         # UI reutilizable (button, table, modal, toast, …)
│       ├── modules/            # Vistas/feature modules (auth, dashboard, users, …)
│       ├── utils/              # formato, fechas, moneda, validación
│       └── validators/         # esquemas de validación
├── functions/                  # Cloud Functions (Node.js 20)
│   ├── src/index.js
│   ├── src/lib/                # helpers (auth, permisos, constantes)
│   └── package.json
├── test/                       # Pruebas con Emulator Suite
├── docs/                       # Documentación (este archivo, modelo de datos, roles)
├── firestore.rules             # Reglas de seguridad de Firestore
├── firestore.indexes.json      # Índices compuestos
├── storage.rules               # Reglas de seguridad de Storage
├── firebase.json               # Configuración del proyecto y emuladores
├── .firebaserc
├── .env.example
└── README.md
```

> **Justificación técnica**: la estructura de referencia del encargo sitúa
> `index.html`, `assets/`, `pages/` y `src/` en la raíz. Firebase Hosting solo
> publica una carpeta (`public/`), por lo que el árbol web se agrupa bajo
> `public/` manteniendo la misma organización interna. Las capas se separan en:
> **Presentación** (pages, components) · **Lógica de negocio** (services,
> modules) · **Acceso a datos** (repositories) · **Autenticación/Autorización**
> (core, services/auth) · **Validaciones** (validators, utils) ·
> **Integraciones externas** (services, functions).

## 4. Modelo multi-tenant

- **`schools/{schoolId}`** es la raíz de cada tenant. `schoolId` es un ID
  autogenerado (impredecible) de Firestore.
- **`users/{uid}`** usa el UID de Firebase Auth como ID y guarda `schoolId`
  como referencia. Los usuarios globales (`SUPER_ADMIN`) tienen `schoolId = null`.
- **Aislamiento garantizado** por: (a) ruta física `schools/{schoolId}`,
  (b) `inSchool()` en las reglas, (c) consultas siempre filtradas por
  `schoolId`/ruta desde el repositorio.

### Estados de suscripción
`PENDING`, `ACTIVE`, `SUSPENDED`, `CANCELLED`. Un tenant `SUSPENDED` puede ser
bloqueado a nivel de reglas/backend (control del súper administrador).

## 5. Autenticación y autorización

- **Inicio de sesión**: email + contraseña (`signInWithEmailAndPassword`).
- **Sesión persistente**: `setPersistence(browserLocalPersistence)`.
- **Recuperación**: `sendPasswordResetEmail` (plantilla nativa de Firebase).
- **Invitaciones**: `inviteUser` (Cloud Function) crea el Auth user + documento
  + claims; el enlace de activación es el reset de contraseña nativo.
- **RBAC**: el documento del usuario almacena `role`, `roleId` y `permissions`
  (array denormalizado, sincronizado por backend). Las reglas leen este
  documento como fuente de verdad.

### Flujo de invitación (sin escalada de privilegios)
1. El administrador invoca `inviteUser(email, roleKey, schoolId?)`.
2. La función verifica (Admin SDK) que el llamador tiene `users:create` y que
   **no puede asignar un rol con más permisos que los suyos**.
3. Crea el Auth user + documento `users/{uid}` + custom claims `{schoolId, role}`.
4. El cliente dispara `sendPasswordResetEmail` para entregar el enlace.

## 6. Auditoría

- **Escritura exclusiva por backend** (`auditLog` callable): identidad real
  desde el contexto autenticado, `serverTimestamp`, IP y user-agent.
- **Reglas**: `allow write: if false` en `.../auditLogs` → el usuario final
  **no puede** insertar/alterar entradas.
- Institucional: `schools/{schoolId}/auditLogs/{id}`. Global (súper admin):
  `auditLogs/{id}`.

## 7. Errores y observabilidad

- `src/core/errors.js`: `AppError` con código + mensaje en español; mapeo de
  códigos Firebase Auth → mensajes de usuario.
- `src/services/notifications.service.js`: notificaciones toast + canal Firestore.
- Auditoría para trazabilidad de acciones sensibles.

## 8. Seguridad (resumen de controles)

| Amenaza | Control |
|---------|---------|
| Acceso cruzado entre instituciones | Ruta `schools/{schoolId}` + `inSchool()` |
| Escalada de privilegios desde navegador | Escritura de `users`/`roles` bloqueada; asignación vía backend |
| Manipulación de auditoría | `allow write: if false` (solo Admin SDK) |
| Acceso a expedientes de menores | Reglas de propiedad (tutor/estudiante) + permisos |
| Datos financieros | Roles ACCOUNTANT/SCHOOL_ADMIN + inmutabilidad (`delete: if false`) |
| Secretos en cliente | `.env.example` + `firebase-config.js` gitignored |
| Archivos maliciosos | Validación MIME + tamaño máximo en `storage.rules` |

## 9. Siguiente fase

Los módulos funcionales (estudiantes, académico, finanzas, reportes) se
implementan **sin modificar los cimientos**: añaden colecciones ya cubiertas por
las reglas, repositorios, servicios y páginas bajo `public/pages/`.
