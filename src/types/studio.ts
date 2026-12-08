export interface CurvePoint {
  x: number;
  y: number;
}

export interface ColorWheelValue {
  x: number;
  y: number;
  luma: number;
}

export interface ImportedLut {
  name: string;
  size: number;
  data: number[];
  intensity: number;
}

export interface PrimaryCorrection {
  exposure: number;
  contrast: number;
  brightness: number;
  saturation: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
}

export interface ColorWheels {
  lift: ColorWheelValue;
  gamma: ColorWheelValue;
  gain: ColorWheelValue;
  offset: ColorWheelValue;
}

export interface RgbCurves {
  master: CurvePoint[];
  red: CurvePoint[];
  green: CurvePoint[];
  blue: CurvePoint[];
}

export interface HslCurves {
  hueVsSat: number[];
  hueVsHue: number[];
  hueVsLuma: number[];
}

export interface GradeEffects {
  vignetteAmount: number;
  vignetteMidpoint: number;
  vignetteFeather: number;
  grainAmount: number;
  grainSize: number;
}

export interface ColorGrade {
  primary: PrimaryCorrection;
  wheels: ColorWheels;
  curves: RgbCurves;
  hsl: HslCurves;
  effects: GradeEffects;
  lut: ImportedLut | null;
}

export type PresetCategory = 'Cinematic' | 'Warm' | 'Cool' | 'Black & White' | 'Custom';

export interface GradePreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  grade: ColorGrade;
  isCustom?: boolean;
}

export interface MediaAsset {
  id: string;
  name: string;
  originalName: string;
  bin: 'Footage' | 'B-Roll' | 'Archive';
  fileSize: number;
  duration: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string | null;
  pixelFormat: string;
  bitrate: number;
  hasAudio: boolean;
  browserPlayable: boolean;
  hasProxy: boolean;
  isSample?: boolean;
  streamUrl: string;
  proxyStreamUrl?: string;
  thumbnailUrl: string;
  createdAt: string;
}

export interface TimelineClip {
  id: string;
  mediaId: string;
  name: string;
  trimStart: number;
  trimEnd: number;
  grade: ColorGrade;
  gradeEnabled: boolean;
}

export interface ProjectData {
  id: string;
  name: string;
  updatedAt: string;
  fps: number;
  resolution: { width: number; height: number };
  clips: TimelineClip[];
  customPresets: GradePreset[];
  selectedClipId: string | null;
  mediaBins: Record<string, MediaAsset['bin']>;
}

export type CompareMode = 'off' | 'split' | 'side-by-side';
export type PreviewResolution = 'full' | 'half' | 'quarter';
export type ScopeType = 'histogram' | 'parade' | 'waveform' | 'vectorscope' | 'quad';
export type WorkspaceTab = 'home' | 'studio' | 'media' | 'scopes' | 'export';

export type ExportFormat = 'mp4_h264' | 'mp4_h265' | 'webm_vp9' | 'mov_prores';
export type ExportResolution = 'source' | '2160p' | '1080p' | '720p' | '480p';
export type ExportFps = 'source' | 23.976 | 24 | 25 | 30 | 60;
export type ExportQuality = 'master' | 'high' | 'medium' | 'web';

export interface ExportConfig {
  scope: 'timeline' | 'selected-clip';
  format: ExportFormat;
  resolution: ExportResolution;
  fps: ExportFps;
  quality: ExportQuality;
  includeAudio: boolean;
  outputName: string;
}

export interface ExportJob {
  id: string;
  outputName: string;
  format: ExportFormat;
  status: 'queued' | 'rendering' | 'completed' | 'error' | 'cancelled';
  progress: number;
  stage: string;
  currentFrame: number;
  fps: number;
  elapsedSec: number;
  fileSize?: number;
  downloadUrl?: string;
  error?: string;
  createdAt: string;
}
