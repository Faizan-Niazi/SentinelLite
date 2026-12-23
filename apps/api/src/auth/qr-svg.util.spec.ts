import { encodeQrMatrix, renderQrSvg } from './qr-svg.util';

describe('qr-svg utility', () => {
  it('encodes an otpauth:// URI into a square matrix with finder patterns', () => {
    const uri =
      'otpauth://totp/SentinelLite:admin%40sentinellite.local?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=SentinelLite';
    const matrix = encodeQrMatrix(uri);

    expect(matrix.length).toBeGreaterThanOrEqual(41); // V6+ for ~115 bytes at EC M
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);

    const n = matrix.length;
    // Top-left 7x7 finder outer ring and center 3x3 dark square
    expect(matrix[0][0]).toBe(true);
    expect(matrix[0][6]).toBe(true);
    expect(matrix[1][1]).toBe(false);
    expect(matrix[3][3]).toBe(true);
    // Top-right and bottom-left finder centers
    expect(matrix[3][n - 4]).toBe(true);
    expect(matrix[n - 4][3]).toBe(true);
    // Mandatory dark module at (n - 8, 8)
    expect(matrix[n - 8][8]).toBe(true);
    // Timing pattern alternating on row 6
    expect(matrix[6][8]).toBe(true);
    expect(matrix[6][9]).toBe(false);
  });

  it('supports long URIs up to ~150 bytes (Version 8 EC M)', () => {
    const longUri =
      'otpauth://totp/SentinelLite:security.analyst@enterprise.sentinellite.local?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=SentinelLite';
    expect(Buffer.byteLength(longUri, 'utf8')).toBeLessThanOrEqual(152);
    const svg = renderQrSvg(longUri);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('returns a well-formed self-contained SVG string', () => {
    const uri =
      'otpauth://totp/SentinelLite:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=SentinelLite';
    const svg = renderQrSvg(uri, { size: 220, quietZone: 4 });

    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="220"');
    expect(svg).toContain('height="220"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<rect ');
    expect(svg).toContain('<path d="M');
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).toContain('fill="#000000"');
  });

  it('throws when payload exceeds maximum supported byte capacity', () => {
    expect(() => renderQrSvg('x'.repeat(250))).toThrow(/exceeds supported maximum/);
  });
});
