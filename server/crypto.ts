import crypto from 'crypto';

/**
 * Hash password with PBKDF2 and random 16-byte salt
 * Format: "salt:iterations:hash"
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 10000;
  const keyLength = 64;
  const digest = 'sha512';
  const derivedKey = crypto.pbkdf2Sync(password, salt, iterations, keyLength, digest);
  return `${salt}:${iterations}:${derivedKey.toString('hex')}`;
}

/**
 * Verify password against "salt:iterations:hash"
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) {
    // Fallback if plain sha256 or simple hash was used
    const simpleHash = crypto.createHash('sha256').update(password).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(simpleHash), Buffer.from(storedHash));
  }

  const [salt, iterationsStr, originalHash] = parts;
  const iterations = parseInt(iterationsStr, 10) || 10000;
  const keyLength = 64;
  const digest = 'sha512';
  const derivedKey = crypto.pbkdf2Sync(password, salt, iterations, keyLength, digest);
  
  try {
    return crypto.timingSafeEqual(Buffer.from(derivedKey.toString('hex')), Buffer.from(originalHash));
  } catch {
    return false;
  }
}

/**
 * Generate secure cryptographically strong random session token (64 hex characters)
 */
export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * DELIXA credential normalization (must match src/lib/crypto.ts exactly):
 * Arabic-Indic digits -> Latin, unicode dashes -> '-', strip zero-width marks.
 */
export function normalizeCredentialString(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString())
    .replace(/[۰-۹]/g, (d) => (d.charCodeAt(0) - 1776).toString())
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/[\u200B-\u200D\uFEFF\u200E\u200F\u202A-\u202E]/g, '')
    .trim();
}

export function normalizeEmployeeId(id: string): string {
  if (!id) return '';
  return normalizeCredentialString(id).toUpperCase().replace(/\s+/g, '');
}

/** Client-side courier password hash (src/lib/crypto.ts hashPassword). */
export function hashCourierPassword(plainText: string, salt = 'delixa_secure_salt_v1'): string {
  if (!plainText) return '';
  const normalized = normalizeCredentialString(plainText);
  const input = `${salt}:${normalized}:${salt}`;
  let hash1 = 0x811c9dc5;
  let hash2 = 0x531fed21;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    hash1 ^= code;
    hash1 = Math.imul(hash1, 0x01000193) >>> 0;
    hash2 = (((hash2 << 5) - hash2 + code * 31) >>> 0) >>> 0;
  }
  const part1 = (hash1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (hash2 >>> 0).toString(16).padStart(8, '0');
  return `dlx_hash_${part1}${part2}`;
}


/** Legacy client-side variant (float multiply, pre-2026 bundles). Verified for old rows. */
export function hashCourierPasswordLegacy(plainText: string, salt = 'delixa_secure_salt_v1'): string {
  if (!plainText) return '';
  const normalized = normalizeCredentialString(plainText);
  const input = `${salt}:${normalized}:${salt}`;
  let hash1 = 0x811c9dc5;
  let hash2 = 0x531fed21;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    hash1 ^= code;
    hash1 = (hash1 * 0x01000193) >>> 0;
    hash2 = ((hash2 << 5) - hash2 + (code * 31)) >>> 0;
  }
  const part1 = (hash1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (hash2 >>> 0).toString(16).padStart(8, '0');
  return `dlx_hash_${part1}${part2}`;
}

/** Verify a courier password the same way the client used to, but on the server. */
export function verifyCourierPassword(enteredPassword: string, storedHash: string, employeeId?: string): boolean {
  if (!enteredPassword || !storedHash) return false;
  const normalized = normalizeCredentialString(enteredPassword);
  if (!normalized) return false;
  const candidates = [normalized, normalized.toUpperCase(), normalized.toLowerCase()];
  if (storedHash.startsWith('dlx_hash_')) {
    return candidates.some((c) => hashCourierPassword(c) === storedHash || hashCourierPasswordLegacy(c) === storedHash);
  }
  if (storedHash.includes(':')) {
    return verifyPassword(normalized, storedHash);
  }
  // Legacy plain-text rows
  return candidates.some((c) => c === storedHash || c === storedHash.trim());
}
