import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import type { AuthUser, AvatarId } from '../types/game';
import { hashPassword, verifyPassword } from '../utils/passwordCrypto';
import { generateUuid } from '../utils/profileUtils';
import { AuthContext, type AuthContextValue, type SignInParams, type SignUpParams } from './useAuth';

export const LOCAL_ACCOUNTS_KEY = 'gq_local_accounts_v1';

function getSessionStorageKey(): string {
  if (typeof window !== 'undefined') {
    const slot = new URLSearchParams(window.location.search).get('profile');
    if (slot && /^[a-z0-9_-]{1,20}$/i.test(slot)) {
      return `gq_local_active_session_v1_${slot}`;
    }
  }
  return 'gq_local_active_session_v1';
}

interface StoredLocalAccount {
  id: string;
  email: string;
  salt?: string;
  hash?: string;
  iterations?: number;
  password?: string; // Legacy plaintext field migrated seamlessly on next sign-in
  username: string;
  avatarId: AvatarId;
  createdAt: number;
}

function readLocalAccounts(): StoredLocalAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalAccount[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: StoredLocalAccount[]) {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function readLocalSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(getSessionStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed?.id || !parsed?.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalSession(user: AuthUser | null) {
  const key = getSessionStorageKey();
  if (!user) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, JSON.stringify(user));
  }
}

function mapSupabaseUser(sbUser: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): AuthUser {
  const meta = sbUser.user_metadata ?? {};
  const metaName = typeof meta.username === 'string' ? meta.username.trim() : '';
  const emailName = (sbUser.email ?? 'player').split('@')[0];
  const avatarId = (typeof meta.avatar_id === 'string' ? meta.avatar_id : 'quill') as AvatarId;
  return {
    id: sbUser.id,
    email: sbUser.email ?? '',
    username: metaName || emailName,
    avatarId,
    isGuest: false,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const authMode: 'supabase' | 'local' = supabase ? 'supabase' : 'local';
  const [user, setUser] = useState<AuthUser | null>(() =>
    supabase ? null : readLocalSession()
  );
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        setUser(mapSupabaseUser(data.session.user));
      } else {
        // Allow optional guest session even when Supabase is configured
        const guest = readLocalSession();
        setUser(guest?.isGuest ? guest : null);
      }
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        writeLocalSession(null);
        setUser(mapSupabaseUser(session.user));
      } else {
        const guest = readLocalSession();
        setUser(guest?.isGuest ? guest : null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async ({ email, password, username, avatarId }: SignUpParams) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();

    if (!cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      throw new Error('Username must be between 3 and 24 characters.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            avatar_id: avatarId,
          },
        },
      });
      if (error) throw new Error(error.message);
      if (!data.user) {
        throw new Error('Account created! Please check your email to confirm sign in.');
      }
      const mapped = mapSupabaseUser(data.user);
      setUser(mapped);
      return mapped;
    }

    // Local Account Registry fallback
    const accounts = readLocalAccounts();
    if (accounts.some((acc) => acc.email === cleanEmail)) {
      throw new Error('An account with this email already exists. Please sign in.');
    }

    const { salt, hash, iterations } = await hashPassword(password);
    const newAccount: StoredLocalAccount = {
      id: `user-${generateUuid()}`,
      email: cleanEmail,
      salt,
      hash,
      iterations,
      username: cleanUsername,
      avatarId,
      createdAt: Date.now(),
    };
    writeLocalAccounts([...accounts, newAccount]);

    const authUser: AuthUser = {
      id: newAccount.id,
      email: newAccount.email,
      username: newAccount.username,
      avatarId: newAccount.avatarId,
      isGuest: false,
    };
    writeLocalSession(authUser);
    setUser(authUser);
    return authUser;
  }, []);

  const signIn = useCallback(async ({ email, password }: SignInParams) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both email and password.');
    }

    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw new Error(error.message);
      if (!data.user) throw new Error('Could not sign in.');
      const mapped = mapSupabaseUser(data.user);
      setUser(mapped);
      return mapped;
    }

    const accounts = readLocalAccounts();
    const matched = accounts.find((acc) => acc.email === cleanEmail);
    if (!matched) {
      throw new Error('Invalid email or password.');
    }

    let authenticated = false;
    if (matched.salt && matched.hash) {
      authenticated = await verifyPassword(password, {
        salt: matched.salt,
        hash: matched.hash,
        iterations: matched.iterations,
      });
    } else if (typeof matched.password === 'string' && matched.password === password) {
      // One-time migration from legacy plaintext account storage to PBKDF2
      authenticated = true;
      const upgraded = await hashPassword(password);
      const updatedList = accounts.map((acc) => {
        if (acc.id !== matched.id) return acc;
        const { password: _legacyPassword, ...rest } = acc;
        void _legacyPassword;
        return {
          ...rest,
          salt: upgraded.salt,
          hash: upgraded.hash,
          iterations: upgraded.iterations,
        };
      });
      writeLocalAccounts(updatedList);
    }

    if (!authenticated) {
      throw new Error('Invalid email or password.');
    }

    const authUser: AuthUser = {
      id: matched.id,
      email: matched.email,
      username: matched.username,
      avatarId: matched.avatarId,
      isGuest: false,
    };
    writeLocalSession(authUser);
    setUser(authUser);
    return authUser;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      throw new Error('Google OAuth requires Supabase configuration.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
  }, []);

  const signInWithMagicLink = useCallback(async (email: string) => {
    if (!supabase) {
      throw new Error('Magic link sign-in requires Supabase configuration.');
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
  }, []);

  const continueAsGuest = useCallback(() => {
    const slot =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('profile')
        : null;
    const guestId = slot ? `guest-${slot}` : 'guest-local';
    const guestUser: AuthUser = {
      id: guestId,
      email: 'guest@local',
      username: 'Player',
      avatarId: 'quill',
      isGuest: true,
    };
    writeLocalSession(guestUser);
    setUser(guestUser);
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    writeLocalSession(null);
    setUser(null);
  }, []);

  const syncAuthIdentity = useCallback(
    (patch: Partial<Pick<AuthUser, 'username' | 'avatarId'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const next: AuthUser = {
          ...prev,
          username: patch.username ?? prev.username,
          avatarId: patch.avatarId ?? prev.avatarId,
        };
        if (!supabase || prev.isGuest) {
          writeLocalSession(next);
          if (!prev.isGuest) {
            const accounts = readLocalAccounts();
            const updated = accounts.map((acc) =>
              acc.id === prev.id
                ? { ...acc, username: next.username, avatarId: next.avatarId }
                : acc
            );
            writeLocalAccounts(updated);
          }
        }
        return next;
      });
    },
    []
  );

  const value: AuthContextValue = {
    user,
    loading,
    authMode,
    signUp,
    signIn,
    signInWithGoogle,
    signInWithMagicLink,
    continueAsGuest,
    signOut,
    syncAuthIdentity,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
