import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { requireJwtSecret } from './jwt-secret';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

// RFC 4648 Base32 encoding without padding (used for TOTP shared secrets).
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

// RFC 4648 Base32 decoding (case-insensitive, ignores whitespace, dashes, and '=').
export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s\-=]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: "${cleaned[i]}"`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

// Generate a cryptographically random 160-bit Base32 TOTP secret.
export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(randomBytes(byteLength));
}

// RFC 6238 HMAC-SHA1 TOTP code generator (6 digits, 30-second step by default).
export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepSeconds = 30,
  digits = 6,
): string {
  const key = base32Decode(secretBase32);
  const counter = BigInt(Math.floor(timestampMs / 1000 / stepSeconds));
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(counter);

  const hmac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return otp.toString().padStart(digits, '0');
}

// Constant-time RFC 6238 verification with a ±window step tolerance (default ±1).
export function verifyTotpCode(
  secretBase32: string,
  code: string,
  timestampMs = Date.now(),
  window = 1,
  stepSeconds = 30,
): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return false;
  }

  const candidateBuf = Buffer.from(normalized, 'utf8');
  let matched = false;

  for (let delta = -window; delta <= window; delta++) {
    const stepMs = timestampMs + delta * stepSeconds * 1000;
    const expected = generateTotpCode(secretBase32, stepMs, stepSeconds, 6);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      matched = true;
    }
  }

  return matched;
}

// Build an otpauth:// Key URI suitable for Google Authenticator, 1Password, Authy, etc.
export function buildOtpauthUrl(
  email: string,
  secret: string,
  issuer = 'SentinelLite',
): string {
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedEmail = encodeURIComponent(email);
  return `otpauth://totp/${encodedIssuer}:${encodedEmail}?secret=${secret}&issuer=${encodedIssuer}`;
}

// Derive a 256-bit AES key from JWT_SECRET via SHA-256.
function deriveEncryptionKey(): Buffer {
  return createHash('sha256').update(requireJwtSecret()).digest();
}

// Encrypt a TOTP secret with AES-256-GCM.
// Stored format: "<iv-hex>:<authTag-hex>:<ciphertext-hex>".
export function encryptSecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
}

// Decrypt an AES-256-GCM encrypted TOTP secret.
export function decryptSecret(encrypted: string): string {
  const parts = encrypted.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }

  const [ivHex, authTagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  if (iv.length !== GCM_IV_BYTES || authTag.length !== GCM_TAG_BYTES) {
    throw new Error('Invalid encrypted secret parameters');
  }

  const key = deriveEncryptionKey();
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}

// Normalize backup code to uppercase alphanumeric characters (strips dashes/spaces).
export function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// SHA-256 hash of a normalized backup code.
export function hashBackupCode(code: string): string {
  return createHash('sha256').update(normalizeBackupCode(code)).digest('hex');
}

// Generate single-use backup codes formatted as XXXX-XXXX using an unambiguous alphabet.
export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j++) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

// Constant-time backup code check that removes the matched hash when consumed.
export function consumeBackupCode(
  code: string,
  storedHashes: string[],
): { matched: boolean; remaining: string[] } {
  const normalized = normalizeBackupCode(code);
  if (normalized.length !== 8 || storedHashes.length === 0) {
    return { matched: false, remaining: storedHashes };
  }

  const candidateHash = Buffer.from(hashBackupCode(normalized), 'hex');
  let matchIndex = -1;

  for (let i = 0; i < storedHashes.length; i++) {
    const storedBuf = Buffer.from(storedHashes[i], 'hex');
    if (
      storedBuf.length === candidateHash.length &&
      timingSafeEqual(storedBuf, candidateHash)
    ) {
      matchIndex = i;
    }
  }

  if (matchIndex === -1) {
    return { matched: false, remaining: storedHashes };
  }

  const remaining = storedHashes.filter((_, idx) => idx !== matchIndex);
  return { matched: true, remaining };
}
