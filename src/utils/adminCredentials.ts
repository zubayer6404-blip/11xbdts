export interface StoredAdminPanelCredentials {
  adminUsername: string;
  adminPasswordSalt: string;
  adminPasswordHash: string;
}

const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeAdminUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateAdminCredentialInputs(
  username: string,
  password: string,
  confirmPassword: string
): { ok: true; username: string } | { ok: false; error: string } {
  const trimmedUser = username.trim();
  if (trimmedUser.length < 3 || trimmedUser.length > 40) {
    return { ok: false, error: 'ইউজারনেম কমপক্ষে ৩ থেকে সর্বোচ্চ ৪০ অক্ষরের হতে হবে।' };
  }
  if (!USERNAME_PATTERN.test(trimmedUser)) {
    return {
      ok: false,
      error: 'ইউজারনেমে শুধু ইংরেজি অক্ষর, সংখ্যা, ডট (.), আন্ডারস্কোর (_) বা হাইফেন (-) ব্যবহার করুন।',
    };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড এক হয়নি।' };
  }
  return { ok: true, username: trimmedUser };
}

export function generateSaltHex(): string {
  const buf = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashAdminPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_BITS
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function createAdminPanelCredentials(
  username: string,
  password: string
): Promise<StoredAdminPanelCredentials> {
  const adminPasswordSalt = generateSaltHex();
  const adminPasswordHash = await hashAdminPassword(password, adminPasswordSalt);
  return {
    adminUsername: username.trim(),
    adminPasswordSalt,
    adminPasswordHash,
  };
}

export async function verifyAdminPanelCredentials(
  inputUsername: string,
  inputPassword: string,
  stored: StoredAdminPanelCredentials
): Promise<boolean> {
  if (
    !stored.adminUsername ||
    stored.adminPasswordSalt.length !== 32 ||
    stored.adminPasswordHash.length !== 64
  ) {
    return false;
  }
  const userMatches = timingSafeEqualStr(
    normalizeAdminUsername(inputUsername),
    normalizeAdminUsername(stored.adminUsername)
  );
  const candidateHash = await hashAdminPassword(inputPassword, stored.adminPasswordSalt);
  const passMatches = timingSafeEqualStr(candidateHash, stored.adminPasswordHash.toLowerCase());
  return userMatches && passMatches;
}
