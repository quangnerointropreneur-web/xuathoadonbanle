import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyAqZzBHnoGZNfcPWjK-dnbdefdj3NZhP9s',
  authDomain: 'hoadonbanle-ce534.firebaseapp.com',
  projectId: 'hoadonbanle-ce534',
  storageBucket: 'hoadonbanle-ce534.firebasestorage.app',
  messagingSenderId: '807079428952',
  appId: '1:807079428952:web:a9e0f983de122deea05b2d',
  measurementId: 'G-9MG5SB7XQC',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);

if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' && !(globalThis as typeof globalThis & { __firebaseAuthEmulator?:boolean }).__firebaseAuthEmulator) {
  connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099', { disableWarnings:true });
  (globalThis as typeof globalThis & { __firebaseAuthEmulator?:boolean }).__firebaseAuthEmulator = true;
}
