import type {
  ColorGrade,
  ColorWheelValue,
  CurvePoint,
  ImportedLut,
} from '../types/studio.ts';

export const HUE_BAND_LABELS = [
  { name: 'Red', hue: 0, color: '#E05252' },
  { name: 'Orange', hue: 45, color: '#E08A3C' },
  { name: 'Yellow', hue: 90, color: '#D6C447' },
  { name: 'Green', hue: 135, color: '#5AB868' },
  { name: 'Cyan', hue: 180, color: '#47B5B8' },
  { name: 'Blue', hue: 225, color: '#4E7FE0' },
  { name: 'Purple', hue: 270, color: '#8E63D6' },
  { name: 'Magenta', hue: 315, color: '#D6569E' },
] as const;

export function createDefaultWheel(): ColorWheelValue {
  return { x: 0, y: 0, luma: 0 };
}

export function createDefaultCurve(): CurvePoint[] {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
}

export function createDefaultGrade(): ColorGrade {
  return {
    primary: {
      exposure: 0,
      contrast: 0,
      brightness: 0,
      saturation: 0,
      temperature: 0,
      tint: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
    },
    wheels: {
      lift: createDefaultWheel(),
      gamma: createDefaultWheel(),
      gain: createDefaultWheel(),
      offset: createDefaultWheel(),
    },
    curves: {
      master: createDefaultCurve(),
      red: createDefaultCurve(),
      green: createDefaultCurve(),
      blue: createDefaultCurve(),
    },
    hsl: {
      hueVsSat: [0, 0, 0, 0, 0, 0, 0, 0],
      hueVsHue: [0, 0, 0, 0, 0, 0, 0, 0],
      hueVsLuma: [0, 0, 0, 0, 0, 0, 0, 0],
    },
    effects: {
      vignetteAmount: 0,
      vignetteMidpoint: 55,
      vignetteFeather: 55,
      grainAmount: 0,
      grainSize: 1.0,
    },
    lut: null,
  };
}

export function cloneGrade(grade: ColorGrade): ColorGrade {
  return {
    primary: { ...grade.primary },
    wheels: {
      lift: { ...grade.wheels.lift },
      gamma: { ...grade.wheels.gamma },
      gain: { ...grade.wheels.gain },
      offset: { ...grade.wheels.offset },
    },
    curves: {
      master: grade.curves.master.map((p) => ({ ...p })),
      red: grade.curves.red.map((p) => ({ ...p })),
      green: grade.curves.green.map((p) => ({ ...p })),
      blue: grade.curves.blue.map((p) => ({ ...p })),
    },
    hsl: {
      hueVsSat: [...grade.hsl.hueVsSat],
      hueVsHue: [...grade.hsl.hueVsHue],
      hueVsLuma: [...grade.hsl.hueVsLuma],
    },
    effects: { ...grade.effects },
    lut: grade.lut
      ? {
          ...grade.lut,
          data: [...grade.lut.data],
        }
      : null,
  };
}

function isCurveIdentity(pts: CurvePoint[]): boolean {
  if (pts.length !== 2) return false;
  return (
    Math.abs(pts[0].x) < 1e-4 &&
    Math.abs(pts[0].y) < 1e-4 &&
    Math.abs(pts[1].x - 1) < 1e-4 &&
    Math.abs(pts[1].y - 1) < 1e-4
  );
}

export function isGradeModified(grade: ColorGrade): boolean {
  const p = grade.primary;
  if (
    p.exposure !== 0 ||
    p.contrast !== 0 ||
    p.brightness !== 0 ||
    p.saturation !== 0 ||
    p.temperature !== 0 ||
    p.tint !== 0 ||
    p.highlights !== 0 ||
    p.shadows !== 0 ||
    p.whites !== 0 ||
    p.blacks !== 0
  ) {
    return true;
  }

  for (const w of [
    grade.wheels.lift,
    grade.wheels.gamma,
    grade.wheels.gain,
    grade.wheels.offset,
  ]) {
    if (
      Math.abs(w.x) > 1e-4 ||
      Math.abs(w.y) > 1e-4 ||
      Math.abs(w.luma) > 1e-4
    ) {
      return true;
    }
  }

  if (
    !isCurveIdentity(grade.curves.master) ||
    !isCurveIdentity(grade.curves.red) ||
    !isCurveIdentity(grade.curves.green) ||
    !isCurveIdentity(grade.curves.blue)
  ) {
    return true;
  }

  if (
    grade.hsl.hueVsSat.some((v) => v !== 0) ||
    grade.hsl.hueVsHue.some((v) => v !== 0) ||
    grade.hsl.hueVsLuma.some((v) => v !== 0)
  ) {
    return true;
  }

  if (grade.effects.vignetteAmount > 0 || grade.effects.grainAmount > 0) {
    return true;
  }

  if (grade.lut && grade.lut.intensity > 0) {
    return true;
  }

  return false;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function hueToRgbUnit(hueDeg: number): [number, number, number] {
  const h = ((hueDeg % 360) + 360) % 360;
  const c = 1;
  const x = 1 - Math.abs(((h / 60) % 2) - 1);
  if (h < 60) return [c, x, 0];
  if (h < 120) return [x, c, 0];
  if (h < 180) return [0, c, x];
  if (h < 240) return [0, x, c];
  if (h < 300) return [x, 0, c];
  return [c, 0, x];
}

export function wheelCoordsToRgbTint(x: number, y: number): [number, number, number] {
  const mag = Math.min(1, Math.hypot(x, y));
  if (mag < 1e-5) return [0, 0, 0];
  const angleDeg = (Math.atan2(-y, x) * 180) / Math.PI;
  const [hr, hg, hb] = hueToRgbUnit(angleDeg);
  const avg = 0.2126 * hr + 0.7152 * hg + 0.0722 * hb;
  return [(hr - avg) * mag, (hg - avg) * mag, (hb - avg) * mag];
}

export function buildCurveTable(rawPoints: CurvePoint[]): Float32Array {
  const table = new Float32Array(256);
  const pts = [...rawPoints]
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => a.x - b.x);

  const points: CurvePoint[] = [];
  for (const p of pts) {
    if (points.length === 0 || p.x - points[points.length - 1].x > 1e-4) {
      points.push(p);
    } else {
      points[points.length - 1] = p;
    }
  }

  if (points.length === 0) {
    for (let i = 0; i < 256; i++) table[i] = i / 255;
    return table;
  }
  if (points.length === 1) {
    table.fill(points[0].y);
    return table;
  }

  const n = points.length;
  const dx = new Float64Array(n - 1);
  const dy = new Float64Array(n - 1);
  const m = new Float64Array(n - 1);

  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1].x - points[i].x;
    dy[i] = points[i + 1].y - points[i].y;
    m[i] = dy[i] / dx[i];
  }

  const tangents = new Float64Array(n);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) * 0.5;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }

  let seg = 0;
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    if (x <= points[0].x) {
      table[i] = points[0].y;
      continue;
    }
    if (x >= points[n - 1].x) {
      table[i] = points[n - 1].y;
      continue;
    }
    while (seg < n - 2 && x > points[seg + 1].x) {
      seg++;
    }
    const h = dx[seg];
    const t = (x - points[seg].x) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y =
      h00 * points[seg].y +
      h10 * h * tangents[seg] +
      h01 * points[seg + 1].y +
      h11 * h * tangents[seg + 1];
    table[i] = clamp01(y);
  }
  return table;
}

function sampleTable(table: Float32Array, v: number): number {
  const c = clamp01(v) * 255;
  const idx = Math.floor(c);
  if (idx >= 255) return table[255];
  const frac = c - idx;
  return table[idx] + (table[idx + 1] - table[idx]) * frac;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) {
    h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  } else if (max === g) {
    h = ((b - r) / d + 2) / 6;
  } else {
    h = ((r - g) / d + 4) / 6;
  }
  return [h, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 1e-6) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

function sampleHueBands(bands: number[], hueNorm: number): number {
  const pos = (((hueNorm % 1) + 1) % 1) * 8;
  const i0 = Math.floor(pos) % 8;
  const i1 = (i0 + 1) % 8;
  const frac = pos - Math.floor(pos);
  const smooth = 0.5 - 0.5 * Math.cos(frac * Math.PI);
  return bands[i0] + (bands[i1] - bands[i0]) * smooth;
}

export function sampleImportedLut(
  lut: ImportedLut,
  r: number,
  g: number,
  b: number
): [number, number, number] {
  const size = lut.size;
  const maxIdx = size - 1;
  const rf = clamp01(r) * maxIdx;
  const gf = clamp01(g) * maxIdx;
  const bf = clamp01(b) * maxIdx;

  const r0 = Math.floor(rf);
  const g0 = Math.floor(gf);
  const b0 = Math.floor(bf);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const dr = rf - r0;
  const dg = gf - g0;
  const db = bf - b0;

  const data = lut.data;
  const strideG = size;
  const strideB = size * size;

  const idx = (ri: number, gi: number, bi: number) =>
    (bi * strideB + gi * strideG + ri) * 3;

  const i000 = idx(r0, g0, b0);
  const i100 = idx(r1, g0, b0);
  const i010 = idx(r0, g1, b0);
  const i110 = idx(r1, g1, b0);
  const i001 = idx(r0, g0, b1);
  const i101 = idx(r1, g0, b1);
  const i011 = idx(r0, g1, b1);
  const i111 = idx(r1, g1, b1);

  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = data[i000 + c] * (1 - dr) + data[i100 + c] * dr;
    const c10 = data[i010 + c] * (1 - dr) + data[i110 + c] * dr;
    const c01 = data[i001 + c] * (1 - dr) + data[i101 + c] * dr;
    const c11 = data[i011 + c] * (1 - dr) + data[i111 + c] * dr;

    const c0 = c00 * (1 - dg) + c10 * dg;
    const c1 = c01 * (1 - dg) + c11 * dg;

    out[c] = c0 * (1 - db) + c1 * db;
  }
  return out;
}

export interface CompiledGrade {
  grade: ColorGrade;
  curveMaster: Float32Array;
  curveRed: Float32Array;
  curveGreen: Float32Array;
  curveBlue: Float32Array;
  hasCurves: boolean;
  hasHsl: boolean;
  liftTint: [number, number, number];
  gammaTint: [number, number, number];
  gainTint: [number, number, number];
  offsetTint: [number, number, number];
}

export function compileGrade(grade: ColorGrade): CompiledGrade {
  const hasCurves =
    !isCurveIdentity(grade.curves.master) ||
    !isCurveIdentity(grade.curves.red) ||
    !isCurveIdentity(grade.curves.green) ||
    !isCurveIdentity(grade.curves.blue);

  const hasHsl =
    grade.hsl.hueVsSat.some((v) => Math.abs(v) > 0.01) ||
    grade.hsl.hueVsHue.some((v) => Math.abs(v) > 0.01) ||
    grade.hsl.hueVsLuma.some((v) => Math.abs(v) > 0.01);

  return {
    grade,
    curveMaster: buildCurveTable(grade.curves.master),
    curveRed: buildCurveTable(grade.curves.red),
    curveGreen: buildCurveTable(grade.curves.green),
    curveBlue: buildCurveTable(grade.curves.blue),
    hasCurves,
    hasHsl,
    liftTint: wheelCoordsToRgbTint(grade.wheels.lift.x, grade.wheels.lift.y),
    gammaTint: wheelCoordsToRgbTint(grade.wheels.gamma.x, grade.wheels.gamma.y),
    gainTint: wheelCoordsToRgbTint(grade.wheels.gain.x, grade.wheels.gain.y),
    offsetTint: wheelCoordsToRgbTint(grade.wheels.offset.x, grade.wheels.offset.y),
  };
}

export function evaluateColorPixel(
  rIn: number,
  gIn: number,
  bIn: number,
  compiled: CompiledGrade
): [number, number, number] {
  const { primary, wheels, hsl, lut } = compiled.grade;

  let r = rIn;
  let g = gIn;
  let b = bIn;

  if (primary.temperature !== 0 || primary.tint !== 0) {
    const temp = primary.temperature / 100;
    const tint = primary.tint / 100;
    r *= 1 + temp * 0.22 + tint * 0.1;
    g *= 1 - tint * 0.16;
    b *= 1 - temp * 0.22 + tint * 0.1;
  }

  if (primary.exposure !== 0) {
    const evMult = Math.pow(2, primary.exposure);
    r *= evMult;
    g *= evMult;
    b *= evMult;
  }

  if (primary.brightness !== 0) {
    const br = (primary.brightness / 100) * 0.35;
    r += br;
    g += br;
    b += br;
  }

  if (primary.contrast !== 0) {
    const c = primary.contrast / 100;
    const factor = c >= 0 ? 1 + c * 1.15 : 1 / (1 - c * 0.9);
    const pivot = 0.45;
    r = (r - pivot) * factor + pivot;
    g = (g - pivot) * factor + pivot;
    b = (b - pivot) * factor + pivot;
  }

  if (
    primary.highlights !== 0 ||
    primary.shadows !== 0 ||
    primary.whites !== 0 ||
    primary.blacks !== 0
  ) {
    const luma = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const shadowMask = Math.pow(1 - luma, 2.2);
    const highlightMask = Math.pow(luma, 2.2);
    const blackMask = Math.pow(1 - luma, 4.0);
    const whiteMask = Math.pow(luma, 4.0);

    const delta =
      (primary.shadows / 100) * 0.32 * shadowMask +
      (primary.highlights / 100) * 0.32 * highlightMask +
      (primary.blacks / 100) * 0.22 * blackMask +
      (primary.whites / 100) * 0.22 * whiteMask;

    r += delta;
    g += delta;
    b += delta;
  }

  const [or, og, ob] = compiled.offsetTint;
  const oLuma = wheels.offset.luma * 0.25;
  r += or * 0.3 + oLuma;
  g += og * 0.3 + oLuma;
  b += ob * 0.3 + oLuma;

  const [lr, lg, lb] = compiled.liftTint;
  const lLuma = wheels.lift.luma * 0.25;
  const liftR = lr * 0.35 + lLuma;
  const liftG = lg * 0.35 + lLuma;
  const liftB = lb * 0.35 + lLuma;
  r = r + liftR * (1 - clamp01(r));
  g = g + liftG * (1 - clamp01(g));
  b = b + liftB * (1 - clamp01(b));

  const [gnr, gng, gnb] = compiled.gainTint;
  const gnLuma = wheels.gain.luma * 0.55;
  r *= Math.max(0.05, 1 + gnr * 0.65 + gnLuma);
  g *= Math.max(0.05, 1 + gng * 0.65 + gnLuma);
  b *= Math.max(0.05, 1 + gnb * 0.65 + gnLuma);

  r = clamp01(r);
  g = clamp01(g);
  b = clamp01(b);

  const [gmr, gmg, gmb] = compiled.gammaTint;
  const gmLuma = wheels.gamma.luma * 0.65;
  const expR = Math.pow(2, -(gmr * 0.7 + gmLuma));
  const expG = Math.pow(2, -(gmg * 0.7 + gmLuma));
  const expB = Math.pow(2, -(gmb * 0.7 + gmLuma));
  if (Math.abs(expR - 1) > 1e-4) r = Math.pow(r, expR);
  if (Math.abs(expG - 1) > 1e-4) g = Math.pow(g, expG);
  if (Math.abs(expB - 1) > 1e-4) b = Math.pow(b, expB);

  if (compiled.hasCurves) {
    r = sampleTable(compiled.curveMaster, r);
    g = sampleTable(compiled.curveMaster, g);
    b = sampleTable(compiled.curveMaster, b);

    r = sampleTable(compiled.curveRed, r);
    g = sampleTable(compiled.curveGreen, g);
    b = sampleTable(compiled.curveBlue, b);
  }

  if (compiled.hasHsl) {
    let [h, s, l] = rgbToHsl(r, g, b);
    const satWeight = Math.min(1, s * 5.0);
    if (satWeight > 1e-4) {
      const satAdj = sampleHueBands(hsl.hueVsSat, h) / 100;
      const hueAdj = sampleHueBands(hsl.hueVsHue, h) / 360;
      const lumaAdj = sampleHueBands(hsl.hueVsLuma, h) / 100;

      h = (((h + hueAdj * satWeight) % 1) + 1) % 1;
      s = clamp01(s * Math.max(0, 1 + satAdj * satWeight));
      l = clamp01(l + lumaAdj * 0.28 * satWeight * (1 - Math.abs(2 * l - 1)));

      [r, g, b] = hslToRgb(h, s, l);
    }
  }

  if (primary.saturation !== 0) {
    const sat = 1 + primary.saturation / 100;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = luma + (r - luma) * sat;
    g = luma + (g - luma) * sat;
    b = luma + (b - luma) * sat;
  }

  r = clamp01(r);
  g = clamp01(g);
  b = clamp01(b);

  if (lut && lut.intensity > 0 && lut.data.length === lut.size * lut.size * lut.size * 3) {
    const [lrOut, lgOut, lbOut] = sampleImportedLut(lut, r, g, b);
    const mix = clamp01(lut.intensity / 100);
    r = r + (lrOut - r) * mix;
    g = g + (lgOut - g) * mix;
    b = b + (lbOut - b) * mix;
  }

  return [clamp01(r), clamp01(g), clamp01(b)];
}

export function bakeGradeTo3DLutTexture(
  grade: ColorGrade,
  size = 17
): Uint8Array {
  const compiled = compileGrade(grade);
  const width = size * size;
  const height = size;
  const out = new Uint8Array(width * height * 4);
  const inv = 1 / (size - 1);

  for (let b = 0; b < size; b++) {
    const bf = b * inv;
    for (let g = 0; g < size; g++) {
      const gf = g * inv;
      for (let r = 0; r < size; r++) {
        const rf = r * inv;
        const [ro, go, bo] = evaluateColorPixel(rf, gf, bf, compiled);
        const x = b * size + r;
        const y = g;
        const offset = (y * width + x) * 4;
        out[offset] = Math.round(ro * 255);
        out[offset + 1] = Math.round(go * 255);
        out[offset + 2] = Math.round(bo * 255);
        out[offset + 3] = 255;
      }
    }
  }
  return out;
}

export function bakeGradeToCubeText(
  grade: ColorGrade,
  size = 33,
  title = 'ColorGrade Export'
): string {
  const compiled = compileGrade(grade);
  const safeTitle = title.replace(/[\r\n"]/g, '').trim() || 'ColorGrade LUT';
  const lines: string[] = [
    `TITLE "${safeTitle}"`,
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];

  const inv = 1 / (size - 1);
  for (let b = 0; b < size; b++) {
    const bf = b * inv;
    for (let g = 0; g < size; g++) {
      const gf = g * inv;
      for (let r = 0; r < size; r++) {
        const rf = r * inv;
        const [ro, go, bo] = evaluateColorPixel(rf, gf, bf, compiled);
        lines.push(`${ro.toFixed(6)} ${go.toFixed(6)} ${bo.toFixed(6)}`);
      }
    }
  }
  return lines.join('\n') + '\n';
}

export function parseCubeLut(text: string, fallbackName = 'Imported LUT'): ImportedLut {
  const lines = text.split(/\r?\n/);
  let title = fallbackName.replace(/\.cube$/i, '');
  let size = 0;
  let is1D = false;
  const data: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('TITLE')) {
      const match = line.match(/^TITLE\s+"?([^"]+)"?/i);
      if (match && match[1]) title = match[1].trim();
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      size = parseInt(parts[1], 10);
      continue;
    }
    if (line.startsWith('LUT_1D_SIZE')) {
      is1D = true;
      continue;
    }
    if (
      line.startsWith('DOMAIN_MIN') ||
      line.startsWith('DOMAIN_MAX') ||
      line.startsWith('LUT_3D_INPUT_RANGE')
    ) {
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        data.push(clamp01(r), clamp01(g), clamp01(b));
      }
    }
  }

  if (is1D && !size) {
    throw new Error('1D .cube LUTs are not supported. Please import a 3D .cube LUT (LUT_3D_SIZE).');
  }
  if (!size || size < 2 || size > 65) {
    throw new Error('Invalid or missing LUT_3D_SIZE header (supported range: 2–65).');
  }

  const expected = size * size * size * 3;
  if (data.length !== expected) {
    throw new Error(
      `Expected ${size * size * size} RGB triplets for ${size}³ LUT, found ${Math.floor(data.length / 3)}.`
    );
  }

  return {
    name: title,
    size,
    data,
    intensity: 100,
  };
}
