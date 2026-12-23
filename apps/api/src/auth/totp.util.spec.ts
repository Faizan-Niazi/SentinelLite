import {
  base32Decode,
  base32Encode,
  buildOtpauthUrl,
  consumeBackupCode,
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  hashBackupCode,
  normalizeBackupCode,
  verifyTotpCode,
} from './totp.util';

describe('totp utilities', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('round-trips Base32 encoding and decoding', () => {
    const raw = Buffer.from('12345678901234567890', 'ascii');
    const encoded = base32Encode(raw);
    expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(encoded).equals(raw)).toBe(true);
    expect(base32Decode('gezd-gnbv gy3t qojq gezd gnbv gy3t qojq==').equals(raw)).toBe(true);
  });

  it('rejects invalid Base32 characters', () => {
    expect(() => base32Decode('INVALID189')).toThrow();
  });

  it('matches RFC 6238 SHA-1 test vectors (6-digit truncation)', () => {
    // RFC 6238 Appendix B seed: "12345678901234567890" (20 bytes)
    const rfcSecret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
    // RFC 6238 8-digit values truncated to last 6 digits:
    expect(generateTotpCode(rfcSecret, 59_000)).toBe('287082');
    expect(generateTotpCode(rfcSecret, 1_111_111_109_000)).toBe('081804');
    expect(generateTotpCode(rfcSecret, 1_111_111_111_000)).toBe('050471');
    expect(generateTotpCode(rfcSecret, 1_234_567_890_000)).toBe('005924');
    expect(generateTotpCode(rfcSecret, 2_000_000_000_000)).toBe('279037');
  });

  it('verifies TOTP codes within a ±1 step window and rejects outside', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const prevCode = generateTotpCode(secret, now - 30_000);
    const currCode = generateTotpCode(secret, now);
    const nextCode = generateTotpCode(secret, now + 30_000);
    const staleCode = generateTotpCode(secret, now - 90_000);

    expect(verifyTotpCode(secret, currCode, now)).toBe(true);
    expect(verifyTotpCode(secret, prevCode, now)).toBe(true);
    expect(verifyTotpCode(secret, nextCode, now)).toBe(true);
    expect(verifyTotpCode(secret, staleCode, now)).toBe(false);
    expect(verifyTotpCode(secret, 'abcdef', now)).toBe(false);
    expect(verifyTotpCode(secret, '12345', now)).toBe(false);
  });

  it('encrypts and decrypts secrets with AES-256-GCM and detects tampering', () => {
    const secret = generateTotpSecret();
    const encrypted1 = encryptSecret(secret);
    const encrypted2 = encryptSecret(secret);

    expect(encrypted1).not.toBe(secret);
    expect(encrypted1).not.toBe(encrypted2); // unique random IV
    expect(encrypted1.split(':')).toHaveLength(3);
    expect(decryptSecret(encrypted1)).toBe(secret);

    const [iv, tag, ct] = encrypted1.split(':');
    const tampered = `${iv}:${tag}:${ct.slice(0, -2)}${ct.endsWith('00') ? 'ff' : '00'}`;
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('builds a valid otpauth:// URI', () => {
    const url = buildOtpauthUrl('admin@sentinellite.local', 'JBSWY3DPEHPK3PXP');
    expect(url).toBe(
      'otpauth://totp/SentinelLite:admin%40sentinellite.local?secret=JBSWY3DPEHPK3PXP&issuer=SentinelLite',
    );
  });

  it('generates, normalizes, hashes, and consumes single-use backup codes', () => {
    const codes = generateBackupCodes(8);
    expect(codes).toHaveLength(8);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    }

    const hashes = codes.map(hashBackupCode);
    const target = codes[3];
    expect(normalizeBackupCode(` ${target.toLowerCase()} `)).toBe(
      target.replace('-', ''),
    );

    const firstUse = consumeBackupCode(target.toLowerCase().replace('-', ' '), hashes);
    expect(firstUse.matched).toBe(true);
    expect(firstUse.remaining).toHaveLength(7);

    // Reusing the same code must fail after consumption.
    const secondUse = consumeBackupCode(target, firstUse.remaining);
    expect(secondUse.matched).toBe(false);
    expect(secondUse.remaining).toHaveLength(7);
  });
});
