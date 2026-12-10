import { createContext, useContext } from 'react';
import type { AuthUser, AvatarId } from '../types/game';

export interface SignUpParams {
  email: string;
  password: string;
  username: string;
  avatarId: AvatarId;
}

export interface SignInParams {
  email: string;
  password: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authMode: 'supabase' | 'local';
  signUp: (params: SignUpParams) => Promise<AuthUser>;
  signIn: (params: SignInParams) => Promise<AuthUser>;
  signInWithGoogle: () => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  syncAuthIdentity: (patch: Partial<Pick<AuthUser, 'username' | 'avatarId'>>) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
