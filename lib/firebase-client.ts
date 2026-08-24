'use client';

import { deleteApp, getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyAqZzBHnoGZNfcPWjK-dnbdefdj3NZhP9s',
  authDomain: 'hoadonbanle-ce534.firebaseapp.com',
  projectId: 'hoadonbanle-ce534',
  storageBucket: 'hoadonbanle-ce534.firebasestorage.app',
  messagingSenderId: '807079428952',
  appId: '1:807079428952:web:a9e0f983de122deea05b2d',
  measurementId: 'G-9MG5SB7XQC',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' && typeof window !== 'undefined') {
  const marker = window as Window & { __firebaseEmulatorsConnected?: boolean };
  if (!marker.__firebaseEmulatorsConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings:true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    marker.__firebaseEmulatorsConnected = true;
  }
}

export async function createManagedAccount(password:string) {
  const accountApp = initializeApp(firebaseConfig, `managed-${crypto.randomUUID()}`);
  const accountAuth = getAuth(accountApp);
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {
    connectAuthEmulator(accountAuth, 'http://127.0.0.1:9099', { disableWarnings:true });
  }
  const authEmail = `${crypto.randomUUID()}@accounts.hoadonbanle.app`;
  try {
    const credential = await createUserWithEmailAndPassword(accountAuth, authEmail, password);
    await signOut(accountAuth);
    return { uid:credential.user.uid, authEmail };
  } finally {
    await deleteApp(accountApp);
  }
}
