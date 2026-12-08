import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Columns2, Film, Upload } from 'lucide-react';
import type { GradePreset, WorkspaceTab } from '../types/studio.ts';
import { BUILTIN_PRESETS } from '../engine/presets.ts';
import {
  bakeGradeTo3DLutTexture,
  compileGrade,
  evaluateColorPixel,
} from '../engine/colorScience.ts';

interface LandingPageProps {
  onNavigate: (tab: WorkspaceTab) => void;
  onImportVideo: () => void;
  onLaunchPresetInStudio: (preset: GradePreset, sampleIndex: number) => void;
}

interface SampleFrame {
  id: string;
  label: string;
  src: string;
  caption: string;
  sampleIndex: number;
}

const SAMPLE_FRAMES: SampleFrame[] = [
  {
    id: 'portrait',
    label: 'Cafe Portrait',
    src: '/src/assets/images/cinema_portrait_still_1796704477726.jpg',
    caption: '1280×720 · 24 fps · Natural Window Key Light',
    sampleIndex: 0,
  },
  {
    id: 'coastal',
    label: 'Coastal Dusk',
    src: '/src/assets/images/coastal_dusk_still_1796704482905.jpg',
    caption: '1280×720 · 24 fps · Wide Dynamic Range Sky',
    sampleIndex: 1,
  },
  {
    id: 'urban',
    label: 'Urban Night',
    src: '/src/assets/images/urban_night_still_1796704481759.jpg',
    caption: '1280×720 · 24 fps · Mixed Tungsten & Neon',
    sampleIndex: 2,
  },
];

const SHOWCASE_PRESET_IDS = [
  'kodak-2383',
  'teal-orange',
  'nordic-cool',
  'noir-hp5',
];

const CAPABILITIES: Array<{
  num: string;
  title: string;
  summary: string;
  details: string;
  target: WorkspaceTab;
  actionLabel: string;
  spanClass: string;
}> = [
  {
    num: '01.',
    title: 'Primary Correction & Tone Range',
    summary:
      'Calibrate white balance, exposure, contrast, saturation, highlights, shadows, whites, and blacks with double-click reset precision.',
    details: 'Temperature · Tint · Exposure EV · Highlights · Shadows · Whites · Blacks',
    target: 'studio',
    actionLabel: 'Open Primary Controls',
    spanClass: 'lg:col-span-7',
  },
  {
    num: '02.',
    title: 'Lift, Gamma, Gain & Offset Wheels',
    summary:
      'Balance shadows, midtones, and highlights independently using interactive chroma wheels with Shift fine-control and master luminance tracks.',
    details: '4-Way Trackball Math · Individual Channel Reset · Real-Time WebGL',
    target: 'studio',
    actionLabel: 'Open Color Wheels',
    spanClass: 'lg:col-span-5',
  },
  {
    num: '03.',
    title: 'RGB Splines, HSL Curves & .cube LUTs',
    summary:
      'Shape tonal roll-off with monotone cubic RGB splines, sculpt 8-band Hue vs Saturation, Hue vs Hue, and Luminance curves, or import/export 33³ .cube files.',
    details: 'RGB Curves · Hue vs Sat/Hue/Luma · Vignette · Film Grain · .cube I/O',
    target: 'studio',
    actionLabel: 'Open Curves & LUTs',
    spanClass: 'lg:col-span-4',
  },
  {
    num: '04.',
    title: 'Live Broadcast Color Scopes',
    summary:
      'Inspect every graded frame in real time across RGB Parade, Luma Waveform, RGB Histogram, and Rec.709 Vectorscope with skin-tone reference lines.',
    details: 'Live & Freeze Modes · Average IRE · Black & Highlight Clipping %',
    target: 'scopes',
    actionLabel: 'Open Scopes Suite',
    spanClass: 'lg:col-span-4',
  },
  {
    num: '05.',
    title: 'Media Pool, Proxies & Sequence Timeline',
    summary:
      'Import local MP4, MOV, WebM, or MKV clips, organize into bins, generate H.264 preview proxies for unsupported codecs, trim In/Out points, and copy grades across clips.',
    details: 'Drag-and-Drop Import · FFmpeg Proxy Builder · 40-Step Undo/Redo',
    target: 'media',
    actionLabel: 'Open Media Library',
    spanClass: 'lg:col-span-4',
  },
  {
    num: '06.',
    title: 'Identical FFmpeg Video Rendering',
    summary:
      'Every clip bakes its complete color pipeline into a 33³ trilinear 3D LUT and renders directly through FFmpeg with live frame progress, cancellation, and full error reporting.',
    details: 'MP4 H.264 · MP4 H.265 · WebM VP9 · Apple ProRes 422 · Up to 4K 60fps',
    target: 'export',
    actionLabel: 'Open Deliver Page',
    spanClass: 'lg:col-span-12',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onImportVideo,
  onLaunchPresetInStudio,
}) => {
  const showcasePresets = SHOWCASE_PRESET_IDS.map(
    (id) => BUILTIN_PRESETS.find((p) => p.id === id)!
  ).filter(Boolean);

  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [activePreset, setActivePreset] = useState<GradePreset>(showcasePresets[0]);
  const [splitPos, setSplitPos] = useState(0.54);
  const [dragging, setDragging] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const activeFrame = SAMPLE_FRAMES[activeFrameIdx];

  const lutTex = useMemo(
    () => bakeGradeTo3DLutTexture(activePreset.grade, 17),
    [activePreset]
  );

  // Render authentic pixel-exact ColorGrade pipeline onto the interactive preview canvas
  const renderComparisonCanvas = (
    img: HTMLImageElement,
    preset: GradePreset,
    bakedLut: Uint8Array,
    split: number
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = 960;
    const height = 540;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.drawImage(img, 0, 0, width, height);
    const frame = ctx.getImageData(0, 0, width, height);
    const data = frame.data;

    const lutSize = 17;
    const lutW = lutSize * lutSize;
    const splitX = Math.floor(split * width);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      for (let x = splitX; x < width; x++) {
        const idx = rowOffset + x * 4;
        const r = (data[idx] / 255) * (lutSize - 1);
        const g = (data[idx + 1] / 255) * (lutSize - 1);
        const b = (data[idx + 2] / 255) * (lutSize - 1);

        const r0 = Math.floor(r);
        const g0 = Math.floor(g);
        const b0 = Math.floor(b);
        const r1 = Math.min(lutSize - 1, r0 + 1);
        const g1 = Math.min(lutSize - 1, g0 + 1);
        const b1 = Math.min(lutSize - 1, b0 + 1);

        const fr = r - r0;
        const fg = g - g0;
        const fb = b - b0;

        const sample = (ri: number, gi: number, bi: number, ch: number) => {
          const px = bi * lutSize + ri;
          const py = gi;
          return bakedLut[(py * lutW + px) * 4 + ch];
        };

        for (let ch = 0; ch < 3; ch++) {
          const c000 = sample(r0, g0, b0, ch);
          const c100 = sample(r1, g0, b0, ch);
          const c010 = sample(r0, g1, b0, ch);
          const c110 = sample(r1, g1, b0, ch);
          const c001 = sample(r0, g0, b1, ch);
          const c101 = sample(r1, g0, b1, ch);
          const c011 = sample(r0, g1, b1, ch);
          const c111 = sample(r1, g1, b1, ch);

          const c00 = c000 + (c100 - c000) * fr;
          const c10 = c010 + (c110 - c010) * fr;
          const c01 = c001 + (c101 - c001) * fr;
          const c11 = c011 + (c111 - c011) * fr;

          const c0 = c00 + (c10 - c00) * fg;
          const c1 = c01 + (c11 - c01) * fg;
          data[idx + ch] = Math.round(c0 + (c1 - c0) * fb);
        }

        // Apply spatial vignette if preset uses it
        const vigAmt = preset.grade.effects.vignetteAmount / 100;
        if (vigAmt > 0.001) {
          const nx = (x / width - 0.5) * 2;
          const ny = (y / height - 0.5) * 2;
          const dist = Math.sqrt(nx * nx + ny * ny);
          const mid = (preset.grade.effects.vignetteMidpoint / 100) * 1.15;
          const feather = Math.max(0.12, (preset.grade.effects.vignetteFeather / 100) * 0.9);
          const t = Math.min(1, Math.max(0, (dist - mid) / feather));
          const smooth = t * t * (3 - 2 * t);
          const mult = 1 - smooth * vigAmt * 0.85;
          data[idx] = Math.round(data[idx] * mult);
          data[idx + 1] = Math.round(data[idx + 1] * mult);
          data[idx + 2] = Math.round(data[idx + 2] * mult);
        }
      }
    }

    ctx.putImageData(frame, 0, 0);
    setCanvasReady(true);
  };

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      renderComparisonCanvas(img, activePreset, lutTex, splitPos);
    };
    img.src = activeFrame.src;
    return () => {
      cancelled = true;
    };
  }, [activeFrame.src]);

  useEffect(() => {
    if (loadedImageRef.current) {
      renderComparisonCanvas(loadedImageRef.current, activePreset, lutTex, splitPos);
    }
  }, [activePreset, lutTex, splitPos]);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: PointerEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const ratio = Math.min(0.92, Math.max(0.08, (e.clientX - rect.left) / rect.width));
      setSplitPos(ratio);
    };
    const handleUp = () => setDragging(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragging]);

  // Quick mid-gray color readout from active preset for concrete spec display
  const midSample = useMemo(
    () => evaluateColorPixel(0.5, 0.5, 0.5, compileGrade(activePreset.grade)),
    [activePreset]
  );

  return (
    <div className="w-full bg-[#111113] text-[#EDEDEA] overflow-x-hidden">
      {/* 1. Full-Bleed Edge-to-Edge Split Hero (Zero left/right gaps) */}
      <section className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-[#26262B]">
        <div className="lg:col-span-5 bg-[#111113] px-6 sm:px-10 lg:px-12 xl:px-14 py-12 lg:py-16 flex flex-col justify-between gap-10">
          <div className="space-y-6">
            <p className="text-xs font-mono text-[#9A9A94] tracking-wide">
              WebGL 3D LUT Engine · Local FFmpeg Mastering · Zero Cloud Upload
            </p>

            <h1
              className="font-display font-semibold tracking-tight text-[#EDEDEA] leading-[1.08]"
              style={{
                fontSize: 'clamp(2.25rem, 3.6vw, 3.5rem)',
                textWrap: 'balance',
              }}
            >
              Cinema color grading with identical FFmpeg export.
            </h1>

            <p className="text-[15px] leading-relaxed text-[#A8A8A2] max-w-[54ch]">
              ColorGrade pairs hardware-accelerated WebGL playback, Lift/Gamma/Gain wheels, RGB and HSL curves, and live broadcast scopes with direct local FFmpeg video mastering. What you grade in the viewport is baked into a 33³ 3D LUT and encoded straight into your final file.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111113]"
              >
                <span>Launch Color Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onImportVideo}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-[#1A1A1F] border border-[#2F2F37] text-[#EDEDEA] hover:border-[#4A4A56] hover:bg-[#222229] transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4 text-[#D98A2B]" />
                <span>Import Local Video</span>
              </button>
            </div>
          </div>

          <div className="pt-6 border-t border-[#222227] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#8E8E89]">
            <span>MP4 · MOV · WebM · MKV</span>
            <span aria-hidden="true">·</span>
            <span>.cube 3D LUT Import & Export</span>
            <span aria-hidden="true">·</span>
            <span>Local JSON Projects</span>
          </div>
        </div>

        <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-[560px] bg-[#0B0B0D] border-t lg:border-t-0 lg:border-l border-[#26262B] overflow-hidden">
          {!heroError ? (
            <img
              src="/src/assets/images/hero_grading_suite_1796705034270.jpg"
              alt="Darkened film color grading suite with reference monitor and precision trackball console"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          ) : (
            <div className="w-full h-full min-h-[340px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1A1815] via-[#131317] to-[#0B0B0D] text-[#8E8E89]">
              <Film className="w-10 h-10 mb-3 text-[#D98A2B]" />
              <span className="text-sm font-medium text-[#D8D8D2]">
                ColorGrade Mastering Suite
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
          <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-[#D8D8D2]">
            <span>Reference Pipeline · Rec.709 · 33³ Trilinear LUT</span>
            <span className="text-[#E8A54B]">WebGL Live Preview → FFmpeg Encode</span>
          </div>
        </div>
      </section>

      {/* 2. Full-Width Edge-to-Edge 4-Column Pipeline Spec Strip (Zero left/right gaps) */}
      <section className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-[#26262B] divide-y sm:divide-y-0 sm:divide-x divide-[#26262B] bg-[#151518]">
        <div className="px-6 py-6">
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#EDEDEA]">
            33³ LUT
          </p>
          <p className="text-xs text-[#9A9A94] mt-1.5 leading-relaxed">
            Shared color math baked identically for real-time WebGL preview and FFmpeg trilinear export.
          </p>
        </div>
        <div className="px-6 py-6">
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#EDEDEA]">
            4 Scopes
          </p>
          <p className="text-xs text-[#9A9A94] mt-1.5 leading-relaxed">
            Real-time RGB Parade, Luma Waveform, Histogram, and Rec.709 Vectorscope with IRE readouts.
          </p>
        </div>
        <div className="px-6 py-6">
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#EDEDEA]">
            4 Codecs
          </p>
          <p className="text-xs text-[#9A9A94] mt-1.5 leading-relaxed">
            Master single clips or trimmed timelines to H.264, H.265, VP9, or 10-bit Apple ProRes 422.
          </p>
        </div>
        <div className="px-6 py-6">
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#EDEDEA]">
            100% Local
          </p>
          <p className="text-xs text-[#9A9A94] mt-1.5 leading-relaxed">
            Runs strictly on local video assets and JSON project files with automatic H.264 proxy support.
          </p>
        </div>
      </section>

      {/* 3. Full-Bleed Edge-to-Edge Interactive Before / After Look Inspector */}
      <section className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-[#26262B]">
        <div
          ref={stageRef}
          className="lg:col-span-8 relative bg-[#0A0A0C] min-h-[300px] sm:min-h-[420px] lg:min-h-[500px] border-b lg:border-b-0 lg:border-r border-[#26262B] select-none overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full object-cover block"
          />

          {!canvasReady && (
            <img
              src={activeFrame.src}
              alt={activeFrame.label}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* Draggable Wipe Divider */}
          <div
            className="absolute top-0 bottom-0 w-px bg-[#D98A2B] pointer-events-none"
            style={{ left: `${splitPos * 100}%` }}
          />
          <button
            type="button"
            aria-label="Drag before and after grade wipe"
            onPointerDown={(e) => {
              e.stopPropagation();
              setDragging(true);
            }}
            style={{ left: `${splitPos * 100}%` }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#151518]/90 border border-[#D98A2B] text-[#EDEDEA] flex items-center justify-center cursor-ew-resize hover:bg-[#222228] transition-colors"
          >
            <Columns2 className="w-4 h-4" />
          </button>

          <div className="absolute top-4 left-5 px-2.5 py-1 rounded bg-black/75 text-xs font-mono text-[#D8D8D2] pointer-events-none">
            Original Source
          </div>
          <div className="absolute top-4 right-5 px-2.5 py-1 rounded bg-black/75 text-xs font-mono text-[#E8A54B] pointer-events-none">
            {activePreset.name}
          </div>
          <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#C8C8C2] pointer-events-none">
            <span className="bg-black/70 px-2 py-0.5 rounded">{activeFrame.caption}</span>
            <span className="bg-black/70 px-2 py-0.5 rounded">
              Drag divider to compare
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#141417] px-6 sm:px-8 py-8 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div>
              <p className="text-xs font-mono text-[#E8A54B]">Interactive Pipeline Preview</p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#EDEDEA] mt-1.5">
                Live color engine, right on the page.
              </h2>
              <p className="text-sm text-[#9A9A94] mt-2 leading-relaxed">
                This before/after canvas runs the exact same 3D LUT math used by the WebGL studio viewer and FFmpeg export renderer.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#C8C8C2]">Select Sample Clip</p>
              <div className="grid grid-cols-3 border border-[#2A2A30] bg-[#111114] divide-x divide-[#2A2A30]">
                {SAMPLE_FRAMES.map((frame, idx) => (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => setActiveFrameIdx(idx)}
                    className={`py-2 px-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                      activeFrameIdx === idx
                        ? 'bg-[#25252C] text-[#EDEDEA]'
                        : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                    }`}
                  >
                    {frame.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#C8C8C2]">Apply Curated Look</p>
              <div className="grid grid-cols-1 border border-[#2A2A30] divide-y divide-[#26262C] bg-[#111114]">
                {showcasePresets.map((preset) => {
                  const selected = preset.id === activePreset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setActivePreset(preset)}
                      className={`px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-[#211E1A] text-[#EDEDEA]'
                          : 'text-[#A4A49F] hover:bg-[#19191E] hover:text-[#EDEDEA]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{preset.name}</p>
                        <p className="text-[11px] text-[#7E7E79] truncate mt-0.5">
                          {preset.description}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          selected ? 'text-[#E8A54B]' : 'text-[#6E6E6A]'
                        }`}
                      >
                        {preset.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 border-t border-[#24242A] pt-4 text-xs font-mono tabular-nums">
              <div>
                <p className="text-[11px] text-[#787873]">Contrast</p>
                <p className="text-[#EDEDEA] mt-0.5">
                  {activePreset.grade.primary.contrast > 0
                    ? `+${activePreset.grade.primary.contrast}`
                    : activePreset.grade.primary.contrast}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#787873]">Saturation</p>
                <p className="text-[#EDEDEA] mt-0.5">
                  {activePreset.grade.primary.saturation > 0
                    ? `+${activePreset.grade.primary.saturation}`
                    : activePreset.grade.primary.saturation}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#787873]">Mid-Gray RGB</p>
                <p className="text-[#E8A54B] mt-0.5">
                  {Math.round(midSample[0] * 100)}/{Math.round(midSample[1] * 100)}/
                  {Math.round(midSample[2] * 100)}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onLaunchPresetInStudio(activePreset, activeFrame.sampleIndex)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] transition-colors whitespace-nowrap"
          >
            <span>Open This Look in Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 4. Full-Bleed Edge-to-Edge Asymmetric Capabilities Grid (Zero gaps between left and right) */}
      <section className="w-full border-b border-[#26262B]">
        <div className="w-full px-6 sm:px-10 py-10 border-b border-[#26262B] bg-[#141417] flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[#9A9A94]">Complete Grading Architecture</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDEDEA] mt-1">
              Six integrated modules, docked edge to edge.
            </h2>
          </div>
          <p className="text-sm text-[#8E8E89] max-w-md">
            Jump directly into any room of the studio. Every change autosaves locally and renders identically through FFmpeg.
          </p>
        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-12 bg-[#26262B] gap-px">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.num}
              className={`${cap.spanClass} bg-[#121215] px-6 sm:px-8 py-8 flex flex-col justify-between gap-6 hover:bg-[#16161A] transition-colors`}
            >
              <div className="space-y-3">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-[#D98A2B] tabular-nums">
                    {cap.num}
                  </span>
                  <h3 className="font-display text-lg font-semibold text-[#EDEDEA]">
                    {cap.title}
                  </h3>
                </div>
                <p className="text-sm text-[#9E9E98] leading-relaxed max-w-[65ch]">
                  {cap.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#222227]">
                <span className="text-xs font-mono text-[#787873]">{cap.details}</span>
                <button
                  type="button"
                  onClick={() => onNavigate(cap.target)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EDEDEA] hover:text-[#E8A54B] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{cap.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Full-Bleed Edge-to-Edge Quiet Footer */}
      <footer className="w-full bg-[#111113] px-6 sm:px-10 py-8 flex flex-wrap items-center justify-between gap-6 text-xs text-[#8E8E89]">
        <div className="flex items-center gap-4">
          <span className="font-display text-sm font-semibold text-[#EDEDEA]">
            ColorGrade
          </span>
          <span aria-hidden="true">·</span>
          <span>Local Video Color Correction & FFmpeg Mastering Studio</span>
        </div>

        <nav aria-label="Footer navigation" className="flex items-center gap-6">
          {(
            [
              { id: 'studio', label: 'Color Studio' },
              { id: 'media', label: 'Media Pool' },
              { id: 'scopes', label: 'Color Scopes' },
              { id: 'export', label: 'Deliver & Export' },
            ] as Array<{ id: WorkspaceTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="hover:text-[#EDEDEA] transition-colors whitespace-nowrap"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </footer>
    </div>
  );
};
