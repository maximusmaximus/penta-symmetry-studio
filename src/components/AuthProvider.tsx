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
  reauthenticateUser,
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
import { getUserProfile, type UserProfile } from '@/lib/firebase/profile';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  /** True when signed in but the user has not locked in their permanent username yet. */
  needsUsername: boolean;
  loading: boolean;
  firebaseReady: boolean;
  authError: string | null;
  signIn: () => Promise<User | null>;
  /** Pop-up only sign-in for use while unsaved work is on the canvas. Never redirects. */
  signInPopupOnly: () => Promise<User | null>;
  signOut: () => Promise<void>;
  reauthenticate: () => Promise<void>;
  setProfile: (next: UserProfile | null) => void;
  refreshProfile: () => Promise<UserProfile | null>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  const loadProfileForUser = useCallback(async (uid: string | null): Promise<UserProfile | null> => {
    if (!uid) {
      setProfile(null);
      setProfileLoading(false);
      return null;
    }
    setProfileLoading(true);
    try {
      const loaded = await getUserProfile(uid);
      setProfile(loaded);
      return loaded;
    } catch {
      setProfile(null);
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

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
      void loadProfileForUser(nextUser?.uid ?? null);
    });
    completeRedirectSignIn().catch((err: unknown) => {
      const message = friendlyAuthErrorMessage(err);
      if (message) setAuthError(message);
    });
    return unsubscribe;
  }, [loadProfileForUser]);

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
      setProfile(null);
    } catch (err) {
      setAuthError(friendlyAuthErrorMessage(err, SIGN_OUT_FAILED_MESSAGE));
    }
  }, []);

  const reauthenticate = useCallback(async () => {
    if (!user) throw new Error('Please sign in first.');
    await reauthenticateUser(user);
  }, [user]);

  const refreshProfile = useCallback(async () => {
    return loadProfileForUser(user?.uid ?? null);
  }, [loadProfileForUser, user?.uid]);

  const clearError = useCallback(() => setAuthError(null), []);
  const needsUsername = Boolean(firebaseReady && user && !profileLoading && !profile);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      profileLoading,
      needsUsername,
      loading,
      firebaseReady,
      authError,
      signIn,
      signInPopupOnly,
      signOut,
      reauthenticate,
      setProfile,
      refreshProfile,
      clearError,
    }),
    [
      user,
      profile,
      profileLoading,
      needsUsername,
      loading,
      firebaseReady,
      authError,
      signIn,
      signInPopupOnly,
      signOut,
      reauthenticate,
      refreshProfile,
      clearError,
    ],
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
