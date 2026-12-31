'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  completeRedirectSignIn,
  signInWithGoogle,
  signInWithGooglePopupOnly,
  signOutUser,
  subscribeAuthState,
} from '@/lib/firebase/auth';
import {
  POPUP_BLOCKED_SAVE_MESSAGE,
  SIGN_OUT_FAILED_MESSAGE,
  friendlyAuthErrorMessage,
  isPopupUnavailable,
} from '@/lib/firebase/authErrors';
import { isFirebaseConfigured } from '@/lib/firebase/config';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  firebaseReady: boolean;
  authError: string | null;
  signIn: () => Promise<User | null>;
  /** Pop-up only sign-in for use while unsaved work is on the canvas. Never redirects. */
  signInPopupOnly: () => Promise<User | null>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  useEffect(() => {
    const ready = isFirebaseConfigured();
    setFirebaseReady(ready);
    if (!ready) {
      setLoading(false);
      return;
    }
    const unsubscribe = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    // Finish a redirect sign-in, if the user is returning from one.
    completeRedirectSignIn().catch((err: unknown) => {
      const message = friendlyAuthErrorMessage(err);
      if (message) setAuthError(message);
    });
    return unsubscribe;
  }, []);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      return await signInWithGoogle();
    } catch (err) {
      setAuthError(friendlyAuthErrorMessage(err));
      return null;
    }
  }, []);

  const signInPopupOnly = useCallback(async () => {
    setAuthError(null);
    try {
      return await signInWithGooglePopupOnly();
    } catch (err) {
      setAuthError(
        isPopupUnavailable(err) ? POPUP_BLOCKED_SAVE_MESSAGE : friendlyAuthErrorMessage(err),
      );
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutUser();
    } catch (err) {
      setAuthError(friendlyAuthErrorMessage(err, SIGN_OUT_FAILED_MESSAGE));
    }
  }, []);

  const clearError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      firebaseReady,
      authError,
      signIn,
      signInPopupOnly,
      signOut,
      clearError,
    }),
    [user, loading, firebaseReady, authError, signIn, signInPopupOnly, signOut, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
