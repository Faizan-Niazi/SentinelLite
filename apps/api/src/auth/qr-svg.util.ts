// Pure TypeScript ISO/IEC 18004 Byte-mode QR Code generator (Versions 1–10,
// Error Correction Level M) outputting a self-contained SVG string.
// Zero external dependencies. Supports UTF-8 payloads up to 213 bytes.

interface QrVersionSpec {
  version: number;
  size: number;
  ecCodewordsPerBlock: number;
  groups: ReadonlyArray<{ blocks: number; dataCodewords: number }>;
  alignmentCenters: ReadonlyArray<number>;
  maxBytes: number;
}

// ISO/IEC 18004 Table 9 & Annex E specifications for EC Level M (format bits: 00).
const VERSION_SPECS: ReadonlyArray<QrVersionSpec> = [
  { version: 1, size: 21, ecCodewordsPerBlock: 10, groups: [{ blocks: 1, dataCodewords: 16 }], alignmentCenters: [], maxBytes: 14 },
  { version: 2, size: 25, ecCodewordsPerBlock: 16, groups: [{ blocks: 1, dataCodewords: 28 }], alignmentCenters: [6, 18], maxBytes: 26 },
  { version: 3, size: 29, ecCodewordsPerBlock: 26, groups: [{ blocks: 1, dataCodewords: 44 }], alignmentCenters: [6, 22], maxBytes: 42 },
  { version: 4, size: 33, ecCodewordsPerBlock: 18, groups: [{ blocks: 2, dataCodewords: 32 }], alignmentCenters: [6, 26], maxBytes: 62 },
  { version: 5, size: 37, ecCodewordsPerBlock: 24, groups: [{ blocks: 2, dataCodewords: 43 }], alignmentCenters: [6, 30], maxBytes: 84 },
  { version: 6, size: 41, ecCodewordsPerBlock: 16, groups: [{ blocks: 4, dataCodewords: 27 }], alignmentCenters: [6, 34], maxBytes: 106 },
  { version: 7, size: 45, ecCodewordsPerBlock: 18, groups: [{ blocks: 4, dataCodewords: 31 }], alignmentCenters: [6, 22, 38], maxBytes: 122 },
  { version: 8, size: 49, ecCodewordsPerBlock: 22, groups: [{ blocks: 2, dataCodewords: 38 }, { blocks: 2, dataCodewords: 39 }], alignmentCenters: [6, 24, 42], maxBytes: 152 },
  { version: 9, size: 53, ecCodewordsPerBlock: 22, groups: [{ blocks: 3, dataCodewords: 36 }, { blocks: 2, dataCodewords: 37 }], alignmentCenters: [6, 26, 46], maxBytes: 180 },
  { version: 10, size: 57, ecCodewordsPerBlock: 26, groups: [{ blocks: 4, dataCodewords: 43 }, { blocks: 1, dataCodewords: 44 }], alignmentCenters: [6, 28, 50], maxBytes: 213 },
];

// EC Level M format indicator bits (ISO/IEC 18004 Table 12).
const EC_LEVEL_M_BITS = 0b00;
const FORMAT_MASK = 0x5412;
const FORMAT_POLY = 0x537;
const VERSION_POLY = 0x1f25;

// GF(256) lookup tables using primitive polynomial 0x11d.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const result = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) {
      result[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return result;
}

function selectVersion(byteLength: number): QrVersionSpec {
  const spec = VERSION_SPECS.find((v) => byteLength <= v.maxBytes);
  if (!spec) {
    throw new Error(
      `QR payload length (${byteLength} bytes) exceeds supported maximum of ${VERSION_SPECS[VERSION_SPECS.length - 1].maxBytes} bytes`,
    );
  }
  return spec;
}

function appendBits(target: number[], value: number, bitCount: number): void {
  for (let i = bitCount - 1; i >= 0; i--) {
    target.push((value >>> i) & 1);
  }
}

function encodeDataCodewords(bytes: Buffer, spec: QrVersionSpec): Uint8Array {
  const totalDataCodewords = spec.groups.reduce(
    (sum, g) => sum + g.blocks * g.dataCodewords,
    0,
  );
  const totalDataBits = totalDataCodewords * 8;
  const bits: number[] = [];

  // Mode indicator: Byte mode (0100)
  appendBits(bits, 0b0100, 4);

  // Character count indicator: 8 bits for V1–V9, 16 bits for V10+
  const countBits = spec.version <= 9 ? 8 : 16;
  appendBits(bits, bytes.length, countBits);

  for (let i = 0; i < bytes.length; i++) {
    appendBits(bits, bytes[i], 8);
  }

  // Terminator (up to 4 zero bits)
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  appendBits(bits, 0, terminatorLen);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  // Pack bits into bytes
  const codewords = new Uint8Array(totalDataCodewords);
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) {
      byte = (byte << 1) | bits[i + j];
    }
    codewords[i / 8] = byte;
  }

  // Pad remaining capacity with alternating 0xEC, 0x11
  let offset = bits.length / 8;
  let padToggle = false;
  while (offset < totalDataCodewords) {
    codewords[offset++] = padToggle ? 0x11 : 0xec;
    padToggle = !padToggle;
  }

  return codewords;
}

function interleaveWithEcc(data: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.groups) {
    for (let b = 0; b < group.blocks; b++) {
      const block = data.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(block);
      eccBlocks.push(rsRemainder(block, spec.ecCodewordsPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const totalLen =
    dataBlocks.reduce((s, b) => s + b.length, 0) +
    eccBlocks.reduce((s, b) => s + b.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;

  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        out[pos++] = block[i];
      }
    }
  }

  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (const block of eccBlocks) {
      out[pos++] = block[i];
    }
  }

  return out;
}

function computeBch(value: number, degree: number, poly: number): number {
  let rem = value << degree;
  for (let i = 5 + degree; i >= degree; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - degree);
    }
  }
  return rem;
}

function computeFormatBits(mask: number): number {
  const data = (EC_LEVEL_M_BITS << 3) | mask;
  const rem = computeBch(data, 10, FORMAT_POLY);
  return ((data << 10) | rem) ^ FORMAT_MASK;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= VERSION_POLY << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function createEmptyMatrix(size: number): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  return {
    modules: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
    isFunction: Array.from({ length: size }, () => Array<boolean>(size).fill(false)),
  };
}

function drawFunctionPatterns(
  modules: boolean[][],
  isFunction: boolean[][],
  spec: QrVersionSpec,
): void {
  const n = spec.size;

  const setFn = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Timing patterns
  for (let i = 0; i < n; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Finder patterns + 1-module white separators
  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = top + dy;
        const c = left + dx;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const dist = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
        const dark = dist !== 2 && dist !== 4;
        setFn(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns (skip corners overlapping finder patterns)
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cy = centers[i];
      const cx = centers[j];
      const overlapsFinder =
        (cy < 9 && cx < 9) ||
        (cy < 9 && cx >= n - 9) ||
        (cy >= n - 9 && cx < 9);
      if (overlapsFinder) continue;

      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFn(cy + dy, cx + dx, dist !== 1);
        }
      }
    }
  }

  // Reserve format info modules + mandatory dark module
  drawFormatBits(modules, isFunction, n, 0);
  setFn(n - 8, 8, true);

  // Version info blocks (required for Version 7+)
  if (spec.version >= 7) {
    const versionBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((versionBits >>> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }
}

function drawFormatBits(
  modules: boolean[][],
  isFunction: boolean[][],
  n: number,
  mask: number,
): void {
  const bits = computeFormatBits(mask);
  const setFn = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Copy 1: around top-left finder
  for (let i = 0; i <= 5; i++) setFn(8, i, ((bits >>> (14 - i)) & 1) === 1);
  setFn(8, 7, ((bits >>> 8) & 1) === 1);
  setFn(8, 8, ((bits >>> 7) & 1) === 1);
  setFn(7, 8, ((bits >>> 6) & 1) === 1);
  for (let i = 0; i <= 5; i++) setFn(5 - i, 8, ((bits >>> (5 - i)) & 1) === 1);

  // Copy 2: bottom-left vertical & top-right horizontal
  for (let i = 0; i < 7; i++) setFn(n - 1 - i, 8, ((bits >>> (14 - i)) & 1) === 1);
  for (let i = 0; i < 8; i++) setFn(8, n - 8 + i, ((bits >>> (7 - i)) & 1) === 1);
}

function placeDataBits(
  modules: boolean[][],
  isFunction: boolean[][],
  codewords: Uint8Array,
): void {
  const n = modules.length;
  const totalBits = codewords.length * 8;
  let bitIndex = 0;

  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < n; vert++) {
      const r = upward ? n - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunction[r][c]) {
          let dark = false;
          if (bitIndex < totalBits) {
            dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex++;
          }
          modules[r][c] = dark;
        }
      }
    }
  }
}

function shouldInvert(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function applyMask(
  modules: boolean[][],
  isFunction: boolean[][],
  mask: number,
): void {
  const n = modules.length;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!isFunction[r][c] && shouldInvert(mask, r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }
}

function computePenalty(modules: boolean[][]): number {
  const n = modules.length;
  let score = 0;

  // Rule 1: runs of 5+ identical modules in rows and columns
  const scoreLine = (getter: (i: number) => boolean) => {
    let runColor = getter(0);
    let runLen = 1;
    for (let i = 1; i < n; i++) {
      const color = getter(i);
      if (color === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  };

  for (let r = 0; r < n; r++) scoreLine((c) => modules[r][c]);
  for (let c = 0; c < n; c++) scoreLine((r) => modules[r][c]);

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns with 4-module light quiet zone
  const matchFinderPattern = (getter: (i: number) => boolean) => {
    for (let i = 0; i <= n - 11; i++) {
      const p0 = getter(i);
      const p1 = getter(i + 1);
      const p2 = getter(i + 2);
      const p3 = getter(i + 3);
      const p4 = getter(i + 4);
      const p5 = getter(i + 5);
      const p6 = getter(i + 6);
      const p7 = getter(i + 7);
      const p8 = getter(i + 8);
      const p9 = getter(i + 9);
      const p10 = getter(i + 10);

      const patternA = p0 && !p1 && p2 && p3 && p4 && !p5 && p6 && !p7 && !p8 && !p9 && !p10;
      const patternB = !p0 && !p1 && !p2 && !p3 && p4 && !p5 && p6 && p7 && p8 && !p9 && p10;
      if (patternA || patternB) score += 40;
    }
  };

  for (let r = 0; r < n; r++) matchFinderPattern((c) => modules[r][c]);
  for (let c = 0; c < n; c++) matchFinderPattern((r) => modules[r][c]);

  // Rule 4: deviation from 50% dark modules
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const percent = (darkCount * 100) / (n * n);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  score += k * 10;

  return score;
}

// Build a boolean QR matrix (true = dark module) for the given UTF-8 text.
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = Buffer.from(text, 'utf8');
  const spec = selectVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, spec);
  const allCodewords = interleaveWithEcc(dataCodewords, spec);

  const { modules, isFunction } = createEmptyMatrix(spec.size);
  drawFunctionPatterns(modules, isFunction, spec);
  placeDataBits(modules, isFunction, allCodewords);

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    applyMask(modules, isFunction, mask);
    drawFormatBits(modules, isFunction, spec.size, mask);
    const score = computePenalty(modules);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
    applyMask(modules, isFunction, mask); // restore unmasked data modules
  }

  applyMask(modules, isFunction, bestMask);
  drawFormatBits(modules, isFunction, spec.size, bestMask);
  return modules;
}

// Render an ISO/IEC 18004 QR code as a crisp, self-contained SVG string.
export function renderQrSvg(
  text: string,
  options: { quietZone?: number; size?: number } = {},
): string {
  const matrix = encodeQrMatrix(text);
  const quietZone = options.quietZone ?? 4;
  const pixelSize = options.size ?? 200;
  const moduleCount = matrix.length;
  const viewSize = moduleCount + quietZone * 2;

  const segments: string[] = [];
  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      if (matrix[r][c]) {
        segments.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${pixelSize}" height="${pixelSize}" role="img" aria-label="QR code for two-factor authentication" shape-rendering="crispEdges">`,
    `<rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/>`,
    `<path d="${segments.join('')}" fill="#000000"/>`,
    `</svg>`,
  ].join('');
}
