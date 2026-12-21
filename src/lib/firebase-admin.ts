import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

const globalForFirebase = globalThis as unknown as {
  __projekroomFirestore?: Firestore;
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

export function getAdminFirestore(): Firestore | null {
  if (!isFirebaseConfigured()) return null;

  if (globalForFirebase.__projekroomFirestore) {
    return globalForFirebase.__projekroomFirestore;
  }

  const privateKey = process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n');

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey,
          }),
        });

  const db = getFirestore(app);
  globalForFirebase.__projekroomFirestore = db;
  return db;
}
