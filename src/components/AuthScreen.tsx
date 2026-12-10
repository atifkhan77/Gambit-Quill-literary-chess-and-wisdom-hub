import {
  AlertTriangle,
  BookOpen,
  Crown,
  Feather,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/useAuth';
import type { AvatarId } from '../types/game';
import { AVATAR_OPTIONS } from '../utils/profileUtils';
import { AvatarIcon } from './AvatarIcon';

export function AuthScreen() {
  const { authMode, signIn, signUp, signInWithGoogle, continueAsGuest } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('quill');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUp({ email, password, username, avatarId });
      } else {
        await signIn({ email, password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1f1813] via-[#2c221b] to-[#17120e] px-4 py-10 text-amber-50 flex items-center justify-center">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-600 to-amber-800 text-amber-50 shadow-lg">
            <Feather className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white">
            Gambit &amp; Quill
          </h1>
          <p className="mt-1 font-serif text-sm text-amber-200/80">
            Literary Chess, Tactics &amp; Private Reading Sanctuary
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-3xl border border-amber-500/20 bg-[#fffcf5] p-6 text-stone-900 shadow-2xl sm:p-8">
          <div className="mb-3 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            <span>
              {authMode === 'supabase' ? 'Cloud Account' : 'Profiles on this device'}
            </span>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold text-stone-700">
              {authMode === 'supabase' ? 'Synced' : 'Local Only'}
            </span>
          </div>

          {/* Tab Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                mode === 'signin'
                  ? 'bg-stone-900 text-amber-50 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                mode === 'signup'
                  ? 'bg-stone-900 text-amber-50 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create Account</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="auth-username"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1"
                  >
                    Chess &amp; Sanctuary Username
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. GrandmasterAtif"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-stone-900"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Choose Emblem
                  </span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {AVATAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarId(opt.id)}
                        title={opt.label}
                        className={`flex flex-col items-center justify-center rounded-xl border p-2 transition cursor-pointer ${
                          avatarId === opt.id
                            ? 'border-amber-700 bg-amber-50 text-amber-900 ring-1 ring-amber-700/30'
                            : 'border-stone-200 bg-white text-stone-500 hover:bg-stone-50'
                        }`}
                      >
                        <AvatarIcon avatarId={opt.id} className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{mode === 'signup' ? 'Creating Account...' : 'Signing In...'}</span>
                </>
              ) : (
                <span>{mode === 'signup' ? 'Create Account (+50 Ink)' : 'Sign In'}</span>
              )}
            </button>
          </form>

          {authMode === 'supabase' && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
            >
              <Crown className="h-4 w-4 text-amber-700" />
              <span>Continue with Google</span>
            </button>
          )}

          <div className="mt-4 border-t border-stone-200 pt-4 text-center">
            <button
              type="button"
              onClick={continueAsGuest}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-900/20 bg-amber-50/70 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-800" />
              <span>Continue as Guest</span>
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-[11px] text-stone-600">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Your Chess Rating, Ink, and Uploaded Books are saved privately to your account.
            </span>
          </div>
          <p className="mt-2 text-center text-[10px] text-stone-500">
            <Lock className="mr-1 inline h-3 w-3" />
            {authMode === 'supabase'
              ? 'Secured with Supabase Auth & Row-Level Security'
              : 'Profiles on this device keep progress separate, but are not protected against someone with access to this browser. Connect Supabase Auth for cloud security.'}
          </p>
        </div>
      </div>
    </div>
  );
}
