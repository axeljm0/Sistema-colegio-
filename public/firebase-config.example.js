/**
 * Axverse School Management System — configuración del SDK web (EJEMPLO).
 *
 * 1. Copia este archivo como `firebase-config.js` (está gitignoreado).
 * 2. Pega los valores de tu proyecto Firebase
 *    (Consola → Configuración del proyecto → Tus apps → SDK web).
 *
 * NOTA: la configuración del SDK web es pública por diseño; NO incluye
 * credenciales privadas. Las claves sensibles (certificados e-CF, SMTP, seed)
 * viven SOLO en Cloud Functions (.env de functions) y nunca aquí.
 */
window.APP_CONFIG = {
  useEmulators: false, // true para trabajar con el Emulator Suite local
  firebase: {
    apiKey: 'AIza...',
    authDomain: 'tu-proyecto.firebaseapp.com',
    projectId: 'tu-proyecto',
    storageBucket: 'tu-proyecto.appspot.com',
    messagingSenderId: '1234567890',
    appId: '1:1234567890:web:abcdef',
  },
};
