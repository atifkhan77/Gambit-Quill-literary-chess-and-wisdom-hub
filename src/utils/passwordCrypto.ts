export const PASSWORD_PBKDF2_ITERATIONS = 310_000;

const textEncoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export interface PasswordHashRecord {
  salt: string;
  hash: string;
  iterations: number;
}

export async function hashPassword(
  password: string,
  salt: Uint8Array = crypto.getRandomValues(new Uint8Array(16)),
  iterations: number = PASSWORD_PBKDF2_ITERATIONS
): Promise<PasswordHashRecord> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    key,
    256
  );

  return {
    salt: toBase64(salt),
    hash: toBase64(new Uint8Array(bits)),
    iterations,
  };
}

export async function verifyPassword(
  password: string,
  record: { salt: string; hash: string; iterations?: number }
): Promise<boolean> {
  try {
    const saltBytes = fromBase64(record.salt);
    const iterations =
      typeof record.iterations === 'number' && record.iterations >= 1000
        ? record.iterations
        : PASSWORD_PBKDF2_ITERATIONS;
    const derived = await hashPassword(password, saltBytes, iterations);
    if (derived.hash.length !== record.hash.length) return false;
    // Constant-time string comparison
    let diff = 0;
    for (let i = 0; i < derived.hash.length; i++) {
      diff |= derived.hash.charCodeAt(i) ^ record.hash.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}
