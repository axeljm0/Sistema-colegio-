# Axverse School — Sistema de Gestión Escolar

Plataforma de gestión administrativa, académica y financiera para instituciones
educativas de República Dominicana, con facturación electrónica (e-CF · DGII).

**Axverse Technologies** — It's Time to Build.

---

## 1. Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | HTML5 + CSS3 + JavaScript ES6 (módulos), sin frameworks |
| Autenticación | Firebase Authentication |
| Base de datos | Cloud Firestore (multi-tenant: `schools/{schoolId}/...`) |
| Archivos | Firebase Storage |
| Backend | Cloud Functions for Firebase (Node.js 20) |
| Hosting | Firebase Hosting |

## 2. Estructura

```
public/                     Sitio publicado (Firebase Hosting)
├── index.html              Enrutador de entrada (login ↔ dashboard)
├── login.html              Inicio de sesión
├── dashboard.html          Shell de la aplicación (hash-router)
├── firebase-config.js      Config SDK web (gitignoreado; ver .example)
├── assets/css/             Design system: variables, base, componentes, layout
├── assets/js/              Entradas: login.js, app.js
└── src/
    ├── config/             Inicialización Firebase + emuladores
    ├── core/               session, router, errores, DOM, constantes
    ├── services/           auth, users, schools, academic, repositorio
    ├── components/         modal, toast, tabla, shell, widgets
    ├── modules/            dashboard, students, academic, finance,
    │                       invoices, reports, users, settings
    └── utils/              formato (DOP/fechas), validadores
functions/                  Cloud Functions (Node.js 20)
├── src/index.js            inviteUser, setUserStatus, auditLog, createSchool,
│                           seedSystemData, registerPayment, generateCharges,
│                           submitEcf
└── src/lib/                helpers (RBAC), constants (permisos), finance
                            (NCF + XML e-CF), dgii (envío real)
docs/                       Arquitectura, modelo de datos, roles y permisos
firestore.rules             Seguridad por institución + RBAC
```

## 3. Puesta en marcha (desarrollo con emuladores)

```bash
# 1. Requisitos: Node 20+, Firebase CLI
npm i -g firebase-tools

# 2. Instalar dependencias de funciones
cd functions && npm install && cd ..

# 3. Arrancar todo el entorno local (Auth :9099, Firestore :8080,
#    Storage :9199, Functions :5001, Hosting :5000)
firebase emulators:start

# 4. Sembrar permisos y roles de sistema (una sola vez)
#    con la clave definida en .env
curl -X POST http://127.0.0.1:5001/demo-axverse/us-central1/seedSystemData \
  -H "x-seed-key: <AXVERSE_SEED_KEY>"

# 5. Abrir http://127.0.0.1:5000/login.html
#    Con SUPER_ADMIN: crear la institución (Cloud Function createSchool),
#    luego invitar a un SCHOOL_ADMIN y activarlo.
```

> `public/firebase-config.js` viene configurado con `useEmulators: true` y un
> proyecto `demo-axverse`: no toca producción. Para producción, copia
> `firebase-config.example.js` con los valores reales y pon
> `useEmulators: false`.

## 4. Despliegue a producción

```bash
firebase use --add                     # asocia tu proyecto real
firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only storage
firebase deploy --only functions
firebase deploy --only hosting
```

Secretos del backend (nunca en el cliente):

```bash
firebase functions:secrets:set AXVERSE_SEED_KEY
# Facturación e-CF (opcional; sin esto los e-CF quedan en PREPARADO):
firebase functions:secrets:set AXVERSE_ECF_ENABLED       # true
firebase functions:secrets:set AXVERSE_ECF_ENDPOINT      # URL e-CF Recepción DGII
firebase functions:secrets:set AXVERSE_ECF_CERT_PATH     # certificado .p12 montado
firebase functions:secrets:set AXVERSE_ECF_CERT_PASSWORD
```

## 5. Operación diaria

1. **Configuración** → datos del colegio, año escolar activo, facturación e-CF.
2. **Estructura académica** → años, grados, secciones, asignaturas, profesores.
3. **Estudiantes** → expedientes, tutores, matrículas por año/sección.
4. **Finanzas** → conceptos de cobro (mensualidad, inscripción…), generación
   masiva de cargos (por grado/sección/todos), registro de pagos parciales o
   totales con asignación a cargos (transacción atómica en backend),
   cuentas por cobrar y lista de morosos.
5. **Facturación** → facturas con correlativo interno y, si está habilitada la
   facturación electrónica, NCF secuencial (E31/E32) + XML e-CF + envío a la
   DGII desde Cloud Functions. Representación impresa lista para PDF.
6. **Reportes** → ingresos por mes, pagos por método, morosos (CSV) y auditoría.

## 6. Facturación electrónica (e-CF)

Implementada según el marco de la DGII (Norma General 06-2018 y manual técnico
e-CF):

- **Tipos soportados**: e31 (crédito fiscal) y e32 (consumo).
- **Numeración**: secuencial transaccional `E3100000001` / `E3200000001`.
- **XML**: generación del comprobante en Cloud Functions y almacenamiento
  junto al comprobante (`electronicInvoices`).
- **Estados**: `PREPARADO → ENVIADO → ACEPTADO / RECHAZADO`.
- **Envío**: exclusivamente en el backend (`functions/src/lib/dgii.js`).
  Sin credenciales/certificado configurados, el envío se rechaza con un
  mensaje claro y el comprobante permanece en PREPARADO: **nunca se simula
  una respuesta de la DGII**.
- **Impresión**: vista de factura con datos de emisor/receptor y totales
  (ITBIS 18 % sobre conceptos gravados), lista para imprimir/PDF.

## 7. Seguridad

- Aislamiento multi-tenant por ruta (`schools/{schoolId}`) + Security Rules.
- RBAC granular (`modulo:accion`) denormalizado en `users/{uid}`; la
  asignación de roles ocurre solo en Cloud Functions (sin escalada).
- Pagos y auditoría inmutables para el cliente (append-only).
- Datos sensibles de menores protegidos con reglas de propiedad
  (tutor/estudiante) además de permisos.
- Secretos y certificados únicamente en el entorno de Cloud Functions.

## 8. Fases posteriores (documentadas, no implementadas)

- Asistencia y disciplina (colecciones `attendance`, `evaluations`,
  `gradesRecords` ya cubiertas por reglas).
- Portal de padres y estudiantes (roles GUARDIAN/STUDENT definidos).
- Comunicaciones (anuncios/notificaciones), calificaciones y horarios.
- Integración e-CF plena (firma XAdES con certificado de la empresa).
