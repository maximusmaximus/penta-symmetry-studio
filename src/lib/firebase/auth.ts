import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth } from './config';

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Completes a pending redirect sign-in when the page loads after returning from the provider.
 * Resolves normally when there is no pending redirect. Throws on redirect failures.
 */
export async function completeRedirectSignIn(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await getRedirectResult(auth);
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/**
 * Pop-up only sign-in. Never falls back to a redirect, so it is safe to use while the
 * user has unsaved work on the canvas (a redirect would reload the page and lose it).
 */
export async function signInWithGooglePopupOnly(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Sign-in isn’t active on this preview yet. Your designs save right in this browser.');
  }
  const credential = await signInWithPopup(auth, createGoogleProvider());
  return credential.user;
}

export async function signInWithGoogle(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Sign-in isn’t active on this preview yet. Your designs save right in this browser.');
  }
  const provider = createGoogleProvider();

  try {
    const credential = await signInWithPopup(auth, provider);
    return credential.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

/**
 * Re-confirms the user's identity via popup before permanent account deletion so deletion
 * completes in a single step without leaving orphaned records behind.
 */
export async function reauthenticateUser(user: User): Promise<void> {
  await reauthenticateWithPopup(user, createGoogleProvider());
}
