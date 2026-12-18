import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, where, orderBy, getDocFromServer, setDoc } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

const FIRESTORE_DATABASE_ID = 'ai-studio-6693610d-2ec3-486d-82e1-c607e64f8c71';
const FUNCTIONS_REGION = 'europe-west2';

// In production the web config is served by Firebase Hosting, so no key is baked into the bundle.
async function loadFirebaseConfig() {
  if (import.meta.env.DEV) {
    return {
      apiKey: import.meta.env.VITE_APP_FIREBASE_API_KEY || "",
      authDomain: import.meta.env.VITE_APP_FIREBASE_AUTH_DOMAIN || "",
      projectId: import.meta.env.VITE_APP_FIREBASE_PROJECT_ID || "",
      appId: import.meta.env.VITE_APP_FIREBASE_APP_ID || "",
    };
  }
  const res = await fetch('/__/firebase/init.json');
  return res.json();
}

// Initialize Firebase SDK
const app = initializeApp(await loadFirebaseConfig());
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);
export const functions = getFunctions(app, FUNCTIONS_REGION);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const signIn = async () => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    console.error("Error signing in", error);
  }
};

export const logOut = async () => {
  await signOut(auth);
};

// Test connection
const testConnection = async () => {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
};
testConnection();
