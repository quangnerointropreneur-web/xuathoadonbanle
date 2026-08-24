import { applicationDefault, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const projectId = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? 'hoadonbanle-ce534';
const storageBucket = process.env.FIREBASE_STORAGE_BUCKET ?? 'hoadonbanle-ce534.firebasestorage.app';

if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199';
}

const app = getApps().length ? getApp() : initializeApp(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true'
  ? { projectId, storageBucket }
  : { credential:applicationDefault(), projectId, storageBucket });

export const adminAuth = getAuth(app);
export const adminDb = getFirestore(app);
export const adminBucket = getStorage(app).bucket(storageBucket);
