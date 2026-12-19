import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { apiUrl } from './apiBase';
import {
  normalizeEmailAddress,
  validateCustomerPasswordStrength,
  validateRegistrationInput,
} from '../utils/customerAuth';

export const ADMIN_EMAIL = 'shiventerprise.business@gmail.com';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Pass explicit firestoreDatabaseId from provisioned config
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export async function configureAuthPersistence(rememberMe = true): Promise<void> {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence,
  );
}

export async function registerWithEmail(params: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  rememberMe?: boolean;
}): Promise<UserCredential> {
  const validation = validateRegistrationInput(params);
  const firstError =
    validation.name || validation.email || validation.password || validation.confirmPassword;
  if (firstError) {
    throw new Error(firstError);
  }

  const normalizedEmail = normalizeEmailAddress(params.email);
  await configureAuthPersistence(params.rememberMe !== false);
  const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, params.password);

  const trimmedName = params.name.trim();
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  await sendVerificationEmail(credential.user);
  return credential;
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<UserCredential> {
  const normalizedEmail = normalizeEmailAddress(params.email);
  if (!normalizedEmail || !params.password) {
    throw new Error('Email address and password are required.');
  }
  await configureAuthPersistence(params.rememberMe !== false);
  const credential = await signInWithEmailAndPassword(auth, normalizedEmail, params.password);
  try {
    await credential.user.reload();
  } catch {
    // Non-fatal; caller checks credential.user.emailVerified
  }
  return credential;
}

export async function signInWithGoogle(rememberMe = true): Promise<UserCredential> {
  await configureAuthPersistence(rememberMe);
  googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signInAdminWithCustomToken(customToken: string): Promise<UserCredential> {
  await configureAuthPersistence(false);
  return signInWithCustomToken(auth, customToken);
}

export async function signInWithGoogleRedirect(rememberMe = true): Promise<void> {
  await configureAuthPersistence(rememberMe);
  googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
  await signInWithRedirect(auth, googleAuthProvider);
}

export async function handleGoogleRedirectResult(): Promise<UserCredential | null> {
  return getRedirectResult(auth);
}

export async function sendVerificationEmail(targetUser?: User | null): Promise<void> {
  const user = targetUser ?? auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to send a verification email.');
  }
  await sendEmailVerification(user);
}

export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to resend the verification email.');
  }
  await user.reload();
  if (user.emailVerified) {
    return;
  }
  await sendEmailVerification(user);
}

export async function reloadCurrentUser(): Promise<User | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  // Ensure fresh ID token claims (email_verified) are pulled after user verifies inbox
  await user.getIdToken(true);
  return auth.currentUser;
}

export async function resetCustomerPassword(email: string): Promise<void> {
  const normalizedEmail = normalizeEmailAddress(email);
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.');
  }
  await sendPasswordResetEmail(auth, normalizedEmail);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export const logOut = signOutUser;

export { validateCustomerPasswordStrength };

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
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), { ...init, headers });
}

export async function adminFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'AVEZQARIO-Admin');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), {
    ...init,
    credentials: 'include',
    headers,
  });
}
