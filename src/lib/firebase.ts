import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GithubAuthProvider, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CustomFirebaseConfig } from '../types/evotest';

function createResilientFirestore(app: FirebaseApp, databaseId?: string): Firestore {
  // Auto-detect long-polling prevents WebChannel [code=unavailable] errors behind proxies/iframes
  const settings = { experimentalAutoDetectLongPolling: true };
  return databaseId
    ? initializeFirestore(app, settings, databaseId)
    : initializeFirestore(app, settings);
}

const defaultApp = initializeApp(firebaseConfig);
const defaultDb = createResilientFirestore(defaultApp, firebaseConfig.firestoreDatabaseId);
const defaultAuth = getAuth(defaultApp);

let customApp: FirebaseApp | null = null;
let activeDb: Firestore = defaultDb;
let activeAuth: Auth = defaultAuth;
let activeProjectId: string = firebaseConfig.projectId;
let usingCustomFirebase = false;

export const db = defaultDb;
export const auth = defaultAuth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const githubProvider = new GithubAuthProvider();

export function getDefaultFirebaseProjectId(): string {
  return firebaseConfig.projectId;
}

export function getActiveDb(): Firestore {
  return activeDb;
}

export function getActiveAuth(): Auth {
  return activeAuth;
}

export function getActiveFirebaseProjectId(): string {
  return activeProjectId;
}

export function isUsingCustomFirebase(): boolean {
  return usingCustomFirebase;
}

/**
 * Dynamically switches active Firebase Auth & Firestore instances between
 * EvoTest's built-in Firebase project and a user's own Firebase project.
 */
export async function configureActiveFirebase(
  customConfig: CustomFirebaseConfig | null
): Promise<void> {
  if (customApp) {
    const appToDelete = customApp;
    customApp = null;
    try {
      await deleteApp(appToDelete);
    } catch {
      // Ignore cleanup race if already deleted
    }
  }

  if (!customConfig) {
    activeDb = defaultDb;
    activeAuth = defaultAuth;
    activeProjectId = firebaseConfig.projectId;
    usingCustomFirebase = false;
    return;
  }

  const appName = `evotest-custom-${Date.now()}`;
  const nextApp = initializeApp(
    {
      apiKey: customConfig.apiKey,
      authDomain: customConfig.authDomain,
      projectId: customConfig.projectId,
      appId: customConfig.appId,
      ...(customConfig.storageBucket ? { storageBucket: customConfig.storageBucket } : {}),
      ...(customConfig.messagingSenderId
        ? { messagingSenderId: customConfig.messagingSenderId }
        : {}),
    },
    appName
  );

  customApp = nextApp;
  activeDb = createResilientFirestore(nextApp, customConfig.firestoreDatabaseId);
  activeAuth = getAuth(nextApp);
  activeProjectId = customConfig.projectId;
  usingCustomFirebase = true;
}

export async function testCustomFirebaseConnection(
  customConfig: CustomFirebaseConfig
): Promise<{ ok: boolean; message: string }> {
  const probeName = `evotest-probe-${Date.now()}`;
  let probeApp: FirebaseApp | null = null;
  try {
    probeApp = initializeApp(
      {
        apiKey: customConfig.apiKey,
        authDomain: customConfig.authDomain,
        projectId: customConfig.projectId,
        appId: customConfig.appId,
        ...(customConfig.storageBucket ? { storageBucket: customConfig.storageBucket } : {}),
        ...(customConfig.messagingSenderId
          ? { messagingSenderId: customConfig.messagingSenderId }
          : {}),
      },
      probeName
    );
    const probeDb = createResilientFirestore(probeApp, customConfig.firestoreDatabaseId);

    await getDocFromServer(doc(probeDb, '_evotest_health', 'ping'));
    return {
      ok: true,
      message: `Connected to Firestore project "${customConfig.projectId}".`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      return {
        ok: true,
        message: `Reachable! Firestore project "${customConfig.projectId}" responded (sign in after saving to authorize reads/writes).`,
      };
    }
    if (
      msg.includes('the client is offline') ||
      msg.includes('unavailable') ||
      msg.includes('Failed to get document')
    ) {
      return {
        ok: false,
        message: `Could not reach Firestore for "${customConfig.projectId}". Verify projectId, apiKey, and Firestore Database ID.`,
      };
    }
    return {
      ok: false,
      message: msg,
    };
  } finally {
    if (probeApp) {
      await deleteApp(probeApp).catch(() => {});
    }
  }
}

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = getActiveAuth().currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  // Only probe Firestore when the browser is online and a user is signed in
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (!getActiveAuth().currentUser) {
    return true;
  }
  try {
    await getDocFromServer(doc(getActiveDb(), 'users', getActiveAuth().currentUser!.uid));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      return false;
    }
    return true;
  }
}
