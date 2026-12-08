export interface ScopeStats {
  avgLumaIre: number;
  shadowClipPct: number;
  highlightClipPct: number;
  avgSatPct: number;
}

export function computeScopeStats(imageData: ImageData): ScopeStats {
  const { data } = imageData;
  const count = data.length / 4;
  if (count === 0) {
    return { avgLumaIre: 0, shadowClipPct: 0, highlightClipPct: 0, avgSatPct: 0 };
  }
  let lumaSum = 0;
  let satSum = 0;
  let shadowClip = 0;
  let highlightClip = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumaSum += luma;
    if (r <= 3 && g <= 3 && b <= 3) shadowClip++;
    if (r >= 252 || g >= 252 || b >= 252) highlightClip++;

    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    satSum += max > 0 ? (max - min) / max : 0;
  }

  return {
    avgLumaIre: Math.round((lumaSum / count / 255) * 100),
    shadowClipPct: Math.round((shadowClip / count) * 1000) / 10,
    highlightClipPct: Math.round((highlightClip / count) * 1000) / 10,
    avgSatPct: Math.round((satSum / count) * 100),
  };
}

function drawGraticule(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  showIreLabels = true
) {
  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(180, 180, 175, 0.55)';

  const padTop = 10;
  const padBottom = 10;
  const plotH = h - padTop - padBottom;

  for (const ire of [0, 25, 50, 75, 100]) {
    const y = Math.round(padTop + plotH * (1 - ire / 100)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    if (showIreLabels) {
      ctx.fillText(String(ire), 4, y - 2);
    }
  }
}

export function drawHistogram(canvas: HTMLCanvasElement, imageData: ImageData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  drawGraticule(ctx, w, h, false);

  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  const histY = new Uint32Array(256);

  const { data } = imageData;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const y = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
    histR[r]++;
    histG[g]++;
    histB[b]++;
    histY[y]++;
  }

  let peak = 1;
  for (let i = 2; i < 254; i++) {
    peak = Math.max(peak, histR[i], histG[i], histB[i], histY[i]);
  }
  const scale = (h - 16) / Math.max(peak, 1);

  const drawChannel = (
    bins: Uint32Array,
    stroke: string,
    fill: string
  ) => {
    ctx.beginPath();
    ctx.moveTo(0, h - 6);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * w;
      const val = Math.min(h - 14, bins[i] * scale);
      ctx.lineTo(x, h - 6 - val);
    }
    ctx.lineTo(w, h - 6);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };

  ctx.globalCompositeOperation = 'screen';
  drawChannel(histR, 'rgba(235, 87, 87, 0.9)', 'rgba(235, 87, 87, 0.22)');
  drawChannel(histG, 'rgba(92, 204, 118, 0.9)', 'rgba(92, 204, 118, 0.22)');
  drawChannel(histB, 'rgba(86, 152, 240, 0.9)', 'rgba(86, 152, 240, 0.22)');
  ctx.globalCompositeOperation = 'source-over';
  drawChannel(histY, 'rgba(235, 233, 226, 0.75)', 'rgba(235, 233, 226, 0.08)');
}

export function drawRgbParade(canvas: HTMLCanvasElement, imageData: ImageData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  drawGraticule(ctx, w, h, true);

  const padTop = 10;
  const padBottom = 10;
  const plotH = h - padTop - padBottom;
  const thirdW = w / 3;

  // Vertical channel dividers
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(thirdW, 0);
  ctx.lineTo(thirdW, h);
  ctx.moveTo(thirdW * 2, 0);
  ctx.lineTo(thirdW * 2, h);
  ctx.stroke();

  const imgOut = ctx.getImageData(0, 0, w, h);
  const out = imgOut.data;
  const src = imageData.data;
  const sw = imageData.width;
  const sh = imageData.height;

  const boost = 28;
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      const si = (sy * sw + sx) * 4;
      const r = src[si];
      const g = src[si + 1];
      const b = src[si + 2];

      const colRatio = sx / sw;

      // Red section
      const rx = Math.min(w - 1, Math.floor(colRatio * (thirdW - 2)) + 1);
      const ry = Math.min(h - 1, Math.max(0, Math.round(padTop + plotH * (1 - r / 255))));
      const ro = (ry * w + rx) * 4;
      out[ro] = Math.min(255, out[ro] + boost * 1.4);
      out[ro + 1] = Math.min(255, out[ro + 1] + boost * 0.25);
      out[ro + 2] = Math.min(255, out[ro + 2] + boost * 0.25);

      // Green section
      const gx = Math.min(w - 1, Math.floor(thirdW + colRatio * (thirdW - 2)) + 1);
      const gy = Math.min(h - 1, Math.max(0, Math.round(padTop + plotH * (1 - g / 255))));
      const go = (gy * w + gx) * 4;
      out[go] = Math.min(255, out[go] + boost * 0.25);
      out[go + 1] = Math.min(255, out[go + 1] + boost * 1.4);
      out[go + 2] = Math.min(255, out[go + 2] + boost * 0.35);

      // Blue section
      const bx = Math.min(w - 1, Math.floor(thirdW * 2 + colRatio * (thirdW - 2)) + 1);
      const by = Math.min(h - 1, Math.max(0, Math.round(padTop + plotH * (1 - b / 255))));
      const bo = (by * w + bx) * 4;
      out[bo] = Math.min(255, out[bo] + boost * 0.3);
      out[bo + 1] = Math.min(255, out[bo + 1] + boost * 0.6);
      out[bo + 2] = Math.min(255, out[bo + 2] + boost * 1.6);
    }
  }

  ctx.putImageData(imgOut, 0, 0);

  // Subtle channel tags
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(235, 95, 95, 0.85)';
  ctx.fillText('R', Math.round(thirdW - 14), 14);
  ctx.fillStyle = 'rgba(95, 210, 125, 0.85)';
  ctx.fillText('G', Math.round(thirdW * 2 - 14), 14);
  ctx.fillStyle = 'rgba(95, 165, 245, 0.85)';
  ctx.fillText('B', Math.round(w - 14), 14);
}

export function drawWaveform(canvas: HTMLCanvasElement, imageData: ImageData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  drawGraticule(ctx, w, h, true);

  const padTop = 10;
  const padBottom = 10;
  const plotH = h - padTop - padBottom;

  const imgOut = ctx.getImageData(0, 0, w, h);
  const out = imgOut.data;
  const src = imageData.data;
  const sw = imageData.width;
  const sh = imageData.height;

  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      const si = (sy * sw + sx) * 4;
      const r = src[si];
      const g = src[si + 1];
      const b = src[si + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      const x = Math.min(w - 1, Math.floor((sx / sw) * w));
      const y = Math.min(h - 1, Math.max(0, Math.round(padTop + plotH * (1 - luma / 255))));
      const o = (y * w + x) * 4;

      // Phosphor-tinted luma trace with subtle color hint
      out[o] = Math.min(255, out[o] + 24 + (r >> 4));
      out[o + 1] = Math.min(255, out[o + 1] + 28 + (g >> 4));
      out[o + 2] = Math.min(255, out[o + 2] + 22 + (b >> 4));
    }
  }

  ctx.putImageData(imgOut, 0, 0);
}

export function drawVectorscope(canvas: HTMLCanvasElement, imageData: ImageData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const radius = Math.min(w, h) * 0.44;

  // Graticule rings
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  for (const frac of [0.25, 0.5, 0.75, 1.0]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crosshair
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.stroke();

  // Rec.709 Skin-tone indicator line (approx 123° in Cb/Cr space -> upper-left)
  const skinAngle = (-123 * Math.PI) / 180;
  ctx.strokeStyle = 'rgba(217, 138, 43, 0.55)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(skinAngle) * radius, cy + Math.sin(skinAngle) * radius);
  ctx.stroke();
  ctx.setLineDash([]);

  // Plot Rec.709 Cb / Cr pixel scatter
  const imgOut = ctx.getImageData(0, 0, w, h);
  const out = imgOut.data;
  const src = imageData.data;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] / 255;
    const g = src[i + 1] / 255;
    const b = src[i + 2] / 255;

    // Rec.709 Cb (U) and Cr (V) in [-0.5, 0.5]
    const cb = -0.1146 * r - 0.3854 * g + 0.5 * b;
    const cr = 0.5 * r - 0.4542 * g - 0.0458 * b;

    const px = Math.round(cx + cb * 2 * radius);
    const py = Math.round(cy - cr * 2 * radius);

    if (px >= 0 && px < w && py >= 0 && py < h) {
      const o = (py * w + px) * 4;
      out[o] = Math.min(255, out[o] + Math.round(r * 45 + 16));
      out[o + 1] = Math.min(255, out[o + 1] + Math.round(g * 45 + 16));
      out[o + 2] = Math.min(255, out[o + 2] + Math.round(b * 45 + 16));
    }
  }

  ctx.putImageData(imgOut, 0, 0);

  // Rec.709 75% Primary/Secondary Target Boxes
  const targets: Array<{ label: string; r: number; g: number; b: number; color: string }> = [
    { label: 'R', r: 0.75, g: 0, b: 0, color: '#E05A5A' },
    { label: 'Mg', r: 0.75, g: 0, b: 0.75, color: '#D663B8' },
    { label: 'B', r: 0, g: 0, b: 0.75, color: '#5A8CE0' },
    { label: 'Cy', r: 0, g: 0.75, b: 0.75, color: '#4AC4C8' },
    { label: 'G', r: 0, g: 0.75, b: 0, color: '#58C46D' },
    { label: 'Yl', r: 0.75, g: 0.75, b: 0, color: '#DEC949' },
  ];

  ctx.font = '9px "JetBrains Mono", monospace';
  for (const t of targets) {
    const cb = -0.1146 * t.r - 0.3854 * t.g + 0.5 * t.b;
    const cr = 0.5 * t.r - 0.4542 * t.g - 0.0458 * t.b;
    const tx = cx + cb * 2 * radius;
    const ty = cy - cr * 2 * radius;
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(tx - 4, ty - 4, 8, 8);
    ctx.fillStyle = t.color;
    ctx.fillText(t.label, tx + 6, ty + 3);
  }
}
