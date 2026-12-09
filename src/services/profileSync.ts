import type { PlayerState } from '../types/game';
import { parseAndMergeProfileBackup, exportProfileBackupJson } from '../utils/profileUtils';

export interface CloudSyncSession {
  userId: string;
  email: string;
  accessToken: string;
}

export interface ProfileSyncAdapter {
  isConfigured: () => boolean;
  sendMagicLink: (email: string) => Promise<void>;
  getStoredSession: () => CloudSyncSession | null;
  signOut: () => void;
  pushProfile: (session: CloudSyncSession, state: PlayerState) => Promise<void>;
  pullAndMergeProfile: (
    session: CloudSyncSession,
    localState: PlayerState
  ) => Promise<PlayerState | null>;
}

const SESSION_KEY = 'gambit_and_quill_cloud_session_v1';

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = (import.meta.env?.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ''), anonKey };
}

export const SupabaseProfileSync: ProfileSyncAdapter = {
  isConfigured() {
    return getSupabaseEnv() !== null;
  },

  async sendMagicLink(email: string) {
    const env = getSupabaseEnv();
    if (!env) {
      throw new Error('Supabase cloud sync is not configured in environment variables.');
    }
    const res = await fetch(`${env.url}/auth/v1/otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.anonKey,
      },
      body: JSON.stringify({
        email: email.trim(),
        create_user: true,
        email_redirect_to: typeof window !== 'undefined' ? window.location.origin : undefined,
      }),
    });
    if (!res.ok) {
      throw new Error(`Could not send magic link (status ${res.status}).`);
    }
  },

  getStoredSession(): CloudSyncSession | null {
    try {
      // Parse Supabase redirect hash if returning from Magic Link
      if (typeof window !== 'undefined' && window.location.hash.includes('access_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        const accessToken = hashParams.get('access_token');
        const email = hashParams.get('email') ?? 'Cloud Player';
        if (accessToken) {
          const session: CloudSyncSession = {
            userId: 'supabase-user',
            email,
            accessToken,
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(session));
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          return session;
        }
      }
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as CloudSyncSession) : null;
    } catch {
      return null;
    }
  },

  signOut() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  },

  async pushProfile(session: CloudSyncSession, state: PlayerState) {
    const env = getSupabaseEnv();
    if (!env) return;
    const payload = exportProfileBackupJson(state);
    const res = await fetch(`${env.url}/rest/v1/player_profiles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.anonKey,
        Authorization: `Bearer ${session.accessToken}`,
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        player_id: state.profile.playerId,
        username: state.profile.username,
        ink: state.ink,
        state_json: payload,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      throw new Error(`Cloud sync push failed (${res.status}).`);
    }
  },

  async pullAndMergeProfile(session: CloudSyncSession, localState: PlayerState) {
    const env = getSupabaseEnv();
    if (!env) return null;
    const res = await fetch(
      `${env.url}/rest/v1/player_profiles?player_id=eq.${encodeURIComponent(
        localState.profile.playerId
      )}&select=state_json`,
      {
        headers: {
          apikey: env.anonKey,
          Authorization: `Bearer ${session.accessToken}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { state_json?: string }[];
    if (!rows[0]?.state_json) return null;
    return parseAndMergeProfileBackup(rows[0].state_json, localState);
  },
};
