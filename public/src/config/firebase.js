/* Inicialización Firebase (SDK modular v10 desde CDN oficial). */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { connectAuthEmulator, getAuth } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { connectFirestoreEmulator, getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { connectFunctionsEmulator, getFunctions } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
import { connectStorageEmulator, getStorage } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js';

const cfg = (window.APP_CONFIG = window.APP_CONFIG || {});
const useEmulators = !!cfg.useEmulators;
const firebaseCfg = useEmulators && !cfg.firebase?.apiKey?.startsWith('AIza')
  ? {
      apiKey: 'demo-axverse-key',
      authDomain: 'axverse-school-demo.firebaseapp.com',
      projectId: 'axverse-school-demo',
      storageBucket: 'axverse-school-demo.appspot.com',
      messagingSenderId: '000000000000',
      appId: '1:000000000000:web:demo',
    }
  : cfg.firebase || {};

export const app = initializeApp(firebaseCfg);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);
export const storage = getStorage(app);

if (useEmulators) {
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  } catch (e) {
    console.warn('Emuladores ya conectados o no disponibles:', e);
  }
}
