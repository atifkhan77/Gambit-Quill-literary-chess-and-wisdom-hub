export const GEMINI_MODEL =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_GEMINI_MODEL as string | undefined)?.trim()) ||
  'gemini-2.5-flash';

const KEY_PREFIX = 'gq_gemini_key_v1:';
const REMEMBER_PREFIX = 'gq_gemini_remember_v1:';

function safeStorageGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeStorageSet(storage: Storage | undefined, key: string, val: string): void {
  try {
    storage?.setItem(key, val);
  } catch {
    // Ignore private-mode storage quota failures
  }
}

function safeStorageRemove(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore
  }
}

function getStorageKey(userId: string): string {
  return `${KEY_PREFIX}${userId || 'default'}`;
}

function getRememberKey(userId: string): string {
  return `${REMEMBER_PREFIX}${userId || 'default'}`;
}

function migrateLegacyEmbeddedKey(userId: string): string {
  if (typeof window === 'undefined' || !userId) return '';
  const storageKeys = [`gambit_and_quill_player_${userId}`, 'gambit_and_quill_player_v1'];

  for (const rawKey of storageKeys) {
    const raw = safeStorageGet(window.localStorage, rawKey);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as {
        generatorConfig?: { geminiApiKey?: string; apiKey?: string };
      };
      const legacySecret =
        parsed?.generatorConfig?.geminiApiKey?.trim() ||
        parsed?.generatorConfig?.apiKey?.trim() ||
        '';
      if (legacySecret) {
        if (parsed.generatorConfig) {
          delete parsed.generatorConfig.geminiApiKey;
          delete parsed.generatorConfig.apiKey;
          safeStorageSet(window.localStorage, rawKey, JSON.stringify(parsed));
        }
        safeStorageSet(window.sessionStorage, getStorageKey(userId), legacySecret);
        return legacySecret;
      }
    } catch {
      // Ignore unparseable legacy entry
    }
  }
  return '';
}

export function readGeminiKey(userId: string): {
  apiKey: string;
  rememberOnDevice: boolean;
} {
  if (typeof window === 'undefined') {
    return { apiKey: '', rememberOnDevice: false };
  }
  const key = getStorageKey(userId);
  const rememberFlag = safeStorageGet(window.localStorage, getRememberKey(userId)) === '1';

  const localVal = safeStorageGet(window.localStorage, key)?.trim() ?? '';
  const sessionVal = safeStorageGet(window.sessionStorage, key)?.trim() ?? '';

  if (rememberFlag && localVal) {
    return { apiKey: localVal, rememberOnDevice: true };
  }
  if (sessionVal) {
    return { apiKey: sessionVal, rememberOnDevice: rememberFlag };
  }
  if (localVal) {
    return { apiKey: localVal, rememberOnDevice: true };
  }

  const migrated = migrateLegacyEmbeddedKey(userId);
  return { apiKey: migrated, rememberOnDevice: false };
}

export function writeGeminiKey(
  userId: string,
  apiKey: string,
  rememberOnDevice: boolean
): void {
  if (typeof window === 'undefined') return;
  const key = getStorageKey(userId);
  const remKey = getRememberKey(userId);
  const cleaned = apiKey.trim();

  safeStorageRemove(window.sessionStorage, key);
  safeStorageRemove(window.localStorage, key);
  safeStorageSet(window.localStorage, remKey, rememberOnDevice ? '1' : '0');

  if (!cleaned) return;

  if (rememberOnDevice) {
    safeStorageSet(window.localStorage, key, cleaned);
  } else {
    safeStorageSet(window.sessionStorage, key, cleaned);
  }
}

export function clearGeminiKey(userId: string): void {
  if (typeof window === 'undefined') return;
  safeStorageRemove(window.sessionStorage, getStorageKey(userId));
  safeStorageRemove(window.localStorage, getStorageKey(userId));
  safeStorageRemove(window.localStorage, getRememberKey(userId));
}
