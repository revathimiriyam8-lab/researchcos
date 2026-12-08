import express from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { spawn, type ChildProcess } from 'child_process';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { bakeGradeToCubeText, clamp } from './src/engine/colorScience.ts';
import type {
  ColorGrade,
  ExportConfig,
  ExportJob,
  MediaAsset,
  ProjectData,
} from './src/types/studio.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'workspace_data');
const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
const THUMBS_DIR = path.resolve(DATA_DIR, 'thumbs');
const LUTS_DIR = path.resolve(DATA_DIR, 'luts');
const EXPORTS_DIR = path.resolve(DATA_DIR, 'exports');
const PROJECTS_DIR = path.resolve(DATA_DIR, 'projects');
const MEDIA_INDEX_PATH = path.resolve(DATA_DIR, 'media-index.json');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const ALLOWED_VIDEO_EXTS = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.m4v',
  '.avi',
  '.mpg',
  '.mpeg',
]);

interface StoredMediaRecord extends MediaAsset {
  fileName: string;
  proxyFileName?: string;
}

interface InternalExportJob extends ExportJob {
  outputPath?: string;
  process?: ChildProcess;
  tempLutPaths: string[];
  startedAtMs: number;
}

const exportJobs = new Map<string, InternalExportJob>();
let ffmpegVersionInfo: { available: boolean; version: string } = {
  available: false,
  version: 'Checking...',
};

function ensureSafeId(id: string): string {
  if (!SAFE_ID_REGEX.test(id)) {
    throw new Error('Invalid identifier');
  }
  return id;
}

function resolveConfinedPath(baseDir: string, fileName: string): string {
  const cleanName = path.basename(fileName);
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolved;
}

function sanitizeDownloadName(name: string, ext: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._ -]/g, '')
    .trim()
    .slice(0, 80);
  const base = cleaned || 'colorgrade-export';
  const withoutExt = base.replace(/\.(mp4|mov|webm|mkv)$/i, '');
  return `${withoutExt}${ext}`;
}

async function ensureDirectories(): Promise<void> {
  await Promise.all([
    fsp.mkdir(MEDIA_DIR, { recursive: true }),
    fsp.mkdir(THUMBS_DIR, { recursive: true }),
    fsp.mkdir(LUTS_DIR, { recursive: true }),
    fsp.mkdir(EXPORTS_DIR, { recursive: true }),
    fsp.mkdir(PROJECTS_DIR, { recursive: true }),
  ]);
}

function runProcess(
  cmd: string,
  args: string[]
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { shell: false });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      resolve({ stdout, stderr, code: code ?? -1 });
    });
  });
}

async function detectFfmpeg(): Promise<void> {
  try {
    const res = await runProcess('ffmpeg', ['-version']);
    if (res.code === 0) {
      const firstLine = res.stdout.split('\n')[0]?.trim() || 'FFmpeg available';
      ffmpegVersionInfo = { available: true, version: firstLine };
    } else {
      ffmpegVersionInfo = { available: false, version: 'FFmpeg unavailable' };
    }
  } catch {
    ffmpegVersionInfo = { available: false, version: 'FFmpeg not installed' };
  }
}

function parseFrameRate(raw: string | undefined): number {
  if (!raw) return 24;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den) && num / den > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 24;
}

interface ProbeResult {
  width: number;
  height: number;
  fps: number;
  duration: number;
  videoCodec: string;
  audioCodec: string | null;
  pixelFormat: string;
  bitrate: number;
  hasAudio: boolean;
  browserPlayable: boolean;
}

async function probeVideo(filePath: string): Promise<ProbeResult> {
  const res = await runProcess('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  if (res.code !== 0) {
    throw new Error('Unable to inspect media file with ffprobe. The file may be corrupted or an unsupported format.');
  }

  const info = JSON.parse(res.stdout) as {
    streams?: Array<Record<string, unknown>>;
    format?: Record<string, unknown>;
  };

  const streams = info.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  if (!videoStream) {
    throw new Error('No video stream found in uploaded file.');
  }
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const width = Number(videoStream.width) || 1280;
  const height = Number(videoStream.height) || 720;
  const fps = parseFrameRate(
    (videoStream.avg_frame_rate as string) || (videoStream.r_frame_rate as string)
  );
  const duration =
    Number(videoStream.duration) ||
    Number(info.format?.duration) ||
    5;
  const videoCodec = String(videoStream.codec_name || 'unknown').toLowerCase();
  const audioCodec = audioStream ? String(audioStream.codec_name || 'aac').toLowerCase() : null;
  const pixelFormat = String(videoStream.pix_fmt || 'yuv420p').toLowerCase();
  const bitrate = Number(info.format?.bit_rate) || Number(videoStream.bit_rate) || 0;

  const ext = path.extname(filePath).toLowerCase();
  const playableCodecs = new Set(['h264', 'vp8', 'vp9', 'av1']);
  const playableContainers = new Set(['.mp4', '.m4v', '.webm']);
  const playablePixFmt =
    pixelFormat === 'yuv420p' ||
    pixelFormat === 'yuvj420p' ||
    pixelFormat === 'nv12';

  const browserPlayable =
    playableCodecs.has(videoCodec) &&
    playableContainers.has(ext) &&
    playablePixFmt;

  return {
    width,
    height,
    fps,
    duration: Math.max(0.1, duration),
    videoCodec,
    audioCodec,
    pixelFormat,
    bitrate,
    hasAudio: Boolean(audioStream),
    browserPlayable,
  };
}

async function extractThumbnail(videoPath: string, thumbPath: string, seekSec = 0.5): Promise<void> {
  const res = await runProcess('ffmpeg', [
    '-y',
    '-ss',
    String(Math.max(0, seekSec)),
    '-i',
    videoPath,
    '-frames:v',
    '1',
    '-vf',
    'scale=480:-2',
    '-q:v',
    '3',
    thumbPath,
  ]);
  if (res.code !== 0) {
    // Retry at frame 0 if seek exceeded short duration
    await runProcess('ffmpeg', [
      '-y',
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=480:-2',
      '-q:v',
      '3',
      thumbPath,
    ]);
  }
}

async function loadMediaIndex(): Promise<StoredMediaRecord[]> {
  try {
    const raw = await fsp.readFile(MEDIA_INDEX_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoredMediaRecord[];
    const valid: StoredMediaRecord[] = [];
    for (const item of parsed) {
      const fullPath = resolveConfinedPath(MEDIA_DIR, item.fileName);
      if (fs.existsSync(fullPath)) {
        valid.push(item);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

async function saveMediaIndex(records: StoredMediaRecord[]): Promise<void> {
  await fsp.writeFile(MEDIA_INDEX_PATH, JSON.stringify(records, null, 2), 'utf-8');
}

function toPublicMedia(rec: StoredMediaRecord): MediaAsset {
  const { fileName: _f, proxyFileName: _p, ...asset } = rec;
  return asset;
}

const SAMPLE_DEFINITIONS = [
  {
    id: 'sample_cafe_portrait',
    name: 'Cafe Window Twilight',
    fileName: 'sample_cafe_portrait.mp4',
    sourceImage: 'src/assets/images/sample_cinema_portrait_1796703312667.jpg',
    bin: 'Footage' as const,
    filter:
      "scale=1344:756:force_original_aspect_ratio=increase,crop=1344:756,crop=1280:720:x='(iw-1280)*t/5':y='(ih-720)/2',format=yuv420p",
  },
  {
    id: 'sample_coastal_dusk',
    name: 'Coastal Dusk Wide',
    fileName: 'sample_coastal_dusk.mp4',
    sourceImage: 'src/assets/images/sample_coastal_dusk_1796703313535.jpg',
    bin: 'Footage' as const,
    filter:
      "scale=1344:756:force_original_aspect_ratio=increase,crop=1344:756,crop=1280:720:x='(iw-1280)*(1-t/5)':y='(ih-720)/2',format=yuv420p",
  },
  {
    id: 'sample_urban_night',
    name: 'Rain Alley Dusk',
    fileName: 'sample_urban_night.mp4',
    sourceImage: 'src/assets/images/sample_urban_night_1796703312557.jpg',
    bin: 'B-Roll' as const,
    filter:
      "scale=1344:756:force_original_aspect_ratio=increase,crop=1344:756,crop=1280:720:x='(iw-1280)/2':y='(ih-720)*t/5',format=yuv420p",
  },
];

let sampleInitPromise: Promise<void> | null = null;

async function ensureSampleFootage(): Promise<void> {
  if (!ffmpegVersionInfo.available) return;
  const existing = await loadMediaIndex();
  const existingIds = new Set(existing.map((m) => m.id));
  let updated = false;

  for (const sample of SAMPLE_DEFINITIONS) {
    if (existingIds.has(sample.id)) continue;
    const imgPath = path.resolve(ROOT_DIR, sample.sourceImage);
    if (!fs.existsSync(imgPath)) continue;

    const outVideo = resolveConfinedPath(MEDIA_DIR, sample.fileName);
    const outThumb = resolveConfinedPath(THUMBS_DIR, `${sample.id}.jpg`);

    if (!fs.existsSync(outVideo)) {
      const res = await runProcess('ffmpeg', [
        '-y',
        '-threads',
        '1',
        '-loop',
        '1',
        '-framerate',
        '24',
        '-i',
        imgPath,
        '-vf',
        sample.filter,
        '-t',
        '5',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '20',
        '-movflags',
        '+faststart',
        outVideo,
      ]);
      if (res.code !== 0) {
        console.error(`Failed to synthesize sample ${sample.id}:`, res.stderr.slice(-400));
        continue;
      }
    }

    if (!fs.existsSync(outThumb)) {
      await extractThumbnail(outVideo, outThumb, 1.0);
    }

    try {
      const stat = await fsp.stat(outVideo);
      const probed = await probeVideo(outVideo);
      existing.push({
        id: sample.id,
        name: sample.name,
        originalName: sample.fileName,
        fileName: sample.fileName,
        bin: sample.bin,
        fileSize: stat.size,
        duration: probed.duration,
        width: probed.width,
        height: probed.height,
        fps: probed.fps,
        videoCodec: probed.videoCodec,
        audioCodec: probed.audioCodec,
        pixelFormat: probed.pixelFormat,
        bitrate: probed.bitrate,
        hasAudio: probed.hasAudio,
        browserPlayable: probed.browserPlayable,
        hasProxy: false,
        isSample: true,
        streamUrl: `/api/media/${sample.id}/stream`,
        thumbnailUrl: `/api/media/${sample.id}/thumb`,
        createdAt: new Date().toISOString(),
      });
      updated = true;
    } catch (err) {
      console.error(`Failed to probe sample ${sample.id}:`, err);
    }
  }

  if (updated) {
    await saveMediaIndex(existing);
  }
}

function getResolutionTarget(
  resSetting: ExportConfig['resolution'],
  sourceW: number,
  sourceH: number
): { width: number; height: number } {
  const makeEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  switch (resSetting) {
    case '2160p':
      return { width: 3840, height: 2160 };
    case '1080p':
      return { width: 1920, height: 1080 };
    case '720p':
      return { width: 1280, height: 720 };
    case '480p':
      return { width: 854, height: 480 };
    case 'source':
    default:
      return { width: makeEven(sourceW), height: makeEven(sourceH) };
  }
}

function getFormatSpec(format: ExportConfig['format'], quality: ExportConfig['quality']) {
  const crfMap = {
    mp4_h264: { master: '14', high: '18', medium: '23', web: '28' },
    mp4_h265: { master: '16', high: '20', medium: '25', web: '30' },
    webm_vp9: { master: '18', high: '24', medium: '31', web: '36' },
    mov_prores: { master: '3', high: '2', medium: '1', web: '0' },
  };

  switch (format) {
    case 'mp4_h265':
      return {
        ext: '.mp4',
        mime: 'video/mp4',
        pixFmt: 'yuv420p',
        videoArgs: [
          '-c:v',
          'libx265',
          '-preset',
          'medium',
          '-crf',
          crfMap.mp4_h265[quality],
          '-tag:v',
          'hvc1',
          '-movflags',
          '+faststart',
        ],
        audioArgs: ['-c:a', 'aac', '-b:a', '192k'],
      };
    case 'webm_vp9':
      return {
        ext: '.webm',
        mime: 'video/webm',
        pixFmt: 'yuv420p',
        videoArgs: [
          '-c:v',
          'libvpx-vp9',
          '-crf',
          crfMap.webm_vp9[quality],
          '-b:v',
          '0',
          '-deadline',
          'good',
          '-cpu-used',
          '4',
        ],
        audioArgs: ['-c:a', 'libopus', '-b:a', '160k'],
      };
    case 'mov_prores':
      return {
        ext: '.mov',
        mime: 'video/quicktime',
        pixFmt: 'yuv422p10le',
        videoArgs: [
          '-c:v',
          'prores_ks',
          '-profile:v',
          crfMap.mov_prores[quality],
          '-vendor',
          'apl0',
        ],
        audioArgs: ['-c:a', 'pcm_s16le'],
      };
    case 'mp4_h264':
    default:
      return {
        ext: '.mp4',
        mime: 'video/mp4',
        pixFmt: 'yuv420p',
        videoArgs: [
          '-c:v',
          'libx264',
          '-preset',
          quality === 'master' ? 'slow' : 'medium',
          '-crf',
          crfMap.mp4_h264[quality],
          '-movflags',
          '+faststart',
        ],
        audioArgs: ['-c:a', 'aac', '-b:a', '192k'],
      };
  }
}

async function startServer() {
  await ensureDirectories();
  await detectFfmpeg();

  const app = express();
  app.use(express.json({ limit: '20mb' }));

  const uploadStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_VIDEO_EXTS.has(ext) ? ext : '.mp4';
      cb(null, `media_${crypto.randomBytes(8).toString('hex')}${safeExt}`);
    },
  });

  const upload = multer({
    storage: uploadStorage,
    limits: { fileSize: 500 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_VIDEO_EXTS.has(ext)) {
        cb(
          new Error(
            `Unsupported file extension "${ext}". Supported formats: MP4, MOV, WebM, MKV, M4V, AVI.`
          )
        );
        return;
      }
      cb(null, true);
    },
  });

  // Health & FFmpeg capability status
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ffmpeg: ffmpegVersionInfo,
    });
  });

  // Media Library: List all local media (synthesizes lightweight samples lazily on first request)
  app.get('/api/media', async (_req, res) => {
    try {
      if (!sampleInitPromise) {
        sampleInitPromise = ensureSampleFootage();
      }
      await sampleInitPromise;
      const records = await loadMediaIndex();
      res.json({ media: records.map(toPublicMedia) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Media Library: Upload local video file
  app.post('/api/media/upload', (req, res) => {
    upload.single('video')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({ error: (uploadErr as Error).message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No video file provided.' });
        return;
      }

      const filePath = resolveConfinedPath(MEDIA_DIR, req.file.filename);
      const mediaId = `med_${crypto.randomBytes(6).toString('hex')}`;
      const thumbPath = resolveConfinedPath(THUMBS_DIR, `${mediaId}.jpg`);

      try {
        if (!ffmpegVersionInfo.available) {
          throw new Error('FFmpeg / FFprobe is unavailable on the server.');
        }

        const probed = await probeVideo(filePath);
        await extractThumbnail(filePath, thumbPath, Math.min(1.0, probed.duration * 0.15));

        const cleanDisplayName = path
          .basename(req.file.originalname, path.extname(req.file.originalname))
          .slice(0, 80);

        const newRecord: StoredMediaRecord = {
          id: mediaId,
          name: cleanDisplayName || 'Imported Clip',
          originalName: req.file.originalname.slice(0, 120),
          fileName: req.file.filename,
          bin: 'Footage',
          fileSize: req.file.size,
          duration: probed.duration,
          width: probed.width,
          height: probed.height,
          fps: probed.fps,
          videoCodec: probed.videoCodec,
          audioCodec: probed.audioCodec,
          pixelFormat: probed.pixelFormat,
          bitrate: probed.bitrate,
          hasAudio: probed.hasAudio,
          browserPlayable: probed.browserPlayable,
          hasProxy: false,
          streamUrl: `/api/media/${mediaId}/stream`,
          thumbnailUrl: `/api/media/${mediaId}/thumb`,
          createdAt: new Date().toISOString(),
        };

        const records = await loadMediaIndex();
        records.unshift(newRecord);
        await saveMediaIndex(records);

        res.status(201).json({ media: toPublicMedia(newRecord) });
      } catch (err) {
        await fsp.unlink(filePath).catch(() => {});
        await fsp.unlink(thumbPath).catch(() => {});
        res.status(422).json({ error: (err as Error).message });
      }
    });
  });

  // Media Library: Generate browser-compatible H.264 proxy for unsupported codecs (ProRes, HEVC, MKV, AVI)
  app.post('/api/media/:id/proxy', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const records = await loadMediaIndex();
      const record = records.find((r) => r.id === id);
      if (!record) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }

      const srcPath = resolveConfinedPath(MEDIA_DIR, record.fileName);
      const proxyFileName = `${id}_proxy.mp4`;
      const proxyPath = resolveConfinedPath(MEDIA_DIR, proxyFileName);

      const ffArgs = [
        '-y',
        '-threads',
        '2',
        '-i',
        srcPath,
        '-vf',
        "scale='min(1280,iw)':-2,format=yuv420p",
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '21',
        '-movflags',
        '+faststart',
      ];
      if (record.hasAudio) {
        ffArgs.push('-c:a', 'aac', '-b:a', '128k');
      } else {
        ffArgs.push('-an');
      }
      ffArgs.push(proxyPath);

      const result = await runProcess('ffmpeg', ffArgs);
      if (result.code !== 0) {
        res.status(500).json({
          error: `FFmpeg failed to generate proxy: ${result.stderr.slice(-300)}`,
        });
        return;
      }

      record.hasProxy = true;
      record.proxyFileName = proxyFileName;
      record.proxyStreamUrl = `/api/media/${id}/stream?proxy=1`;
      await saveMediaIndex(records);

      res.json({ media: toPublicMedia(record) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Media Library: Update bin or rename
  app.patch('/api/media/:id', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const records = await loadMediaIndex();
      const record = records.find((r) => r.id === id);
      if (!record) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        record.name = req.body.name.trim().slice(0, 80);
      }
      if (
        req.body?.bin === 'Footage' ||
        req.body?.bin === 'B-Roll' ||
        req.body?.bin === 'Archive'
      ) {
        record.bin = req.body.bin;
      }
      await saveMediaIndex(records);
      res.json({ media: toPublicMedia(record) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Media Library: Delete media asset
  app.delete('/api/media/:id', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const records = await loadMediaIndex();
      const idx = records.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Media asset not found.' });
        return;
      }
      const [removed] = records.splice(idx, 1);
      await saveMediaIndex(records);

      await fsp.unlink(resolveConfinedPath(MEDIA_DIR, removed.fileName)).catch(() => {});
      if (removed.proxyFileName) {
        await fsp
          .unlink(resolveConfinedPath(MEDIA_DIR, removed.proxyFileName))
          .catch(() => {});
      }
      await fsp.unlink(resolveConfinedPath(THUMBS_DIR, `${id}.jpg`)).catch(() => {});

      res.json({ deleted: id });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Media Streaming with HTTP 206 Partial Content Range support for smooth frame-accurate seeking
  app.get('/api/media/:id/stream', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const records = await loadMediaIndex();
      const record = records.find((r) => r.id === id);
      if (!record) {
        res.status(404).json({ error: 'Media not found' });
        return;
      }

      const useProxy = req.query.proxy === '1' && record.proxyFileName;
      const targetName = useProxy ? record.proxyFileName! : record.fileName;
      const filePath = resolveConfinedPath(MEDIA_DIR, targetName);
      const stat = await fsp.stat(filePath);
      const fileSize = stat.size;

      const ext = path.extname(filePath).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.mp4': 'video/mp4',
        '.m4v': 'video/mp4',
        '.webm': 'video/webm',
        '.mov': 'video/quicktime',
        '.mkv': 'video/x-matroska',
        '.avi': 'video/x-msvideo',
      };
      const contentType = mimeMap[ext] || 'application/octet-stream';

      const range = req.headers.range;
      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        const start = match && match[1] ? parseInt(match[1], 10) : 0;
        const end =
          match && match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
        if (start >= fileSize || start > end) {
          res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'private, max-age=3600',
        });
        fs.createReadStream(filePath).pipe(res);
      }
    } catch {
      res.status(404).end();
    }
  });

  // Media Thumbnail
  app.get('/api/media/:id/thumb', (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const thumbPath = resolveConfinedPath(THUMBS_DIR, `${id}.jpg`);
      if (!fs.existsSync(thumbPath)) {
        res.status(404).end();
        return;
      }
      res.sendFile(thumbPath);
    } catch {
      res.status(400).end();
    }
  });

  // Local JSON Project Persistence (no database)
  app.get('/api/projects', async (_req, res) => {
    try {
      const files = await fsp.readdir(PROJECTS_DIR);
      const projects: Array<{
        id: string;
        name: string;
        updatedAt: string;
        clipCount: number;
      }> = [];
      for (const f of files) {
        if (!f.endsWith('.json')) continue;
        try {
          const full = resolveConfinedPath(PROJECTS_DIR, f);
          const content = JSON.parse(await fsp.readFile(full, 'utf-8')) as ProjectData;
          projects.push({
            id: content.id,
            name: content.name,
            updatedAt: content.updatedAt,
            clipCount: Array.isArray(content.clips) ? content.clips.length : 0,
          });
        } catch {
          // Ignore malformed project files
        }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.json({ projects });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/projects/:id', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const filePath = resolveConfinedPath(PROJECTS_DIR, `${id}.json`);
      const content = JSON.parse(await fsp.readFile(filePath, 'utf-8')) as ProjectData;
      res.json({ project: content });
    } catch {
      res.status(404).json({ error: 'Project configuration not found.' });
    }
  });

  app.post('/api/projects', async (req, res) => {
    try {
      const project = req.body?.project as ProjectData | undefined;
      if (!project || typeof project !== 'object') {
        res.status(400).json({ error: 'Invalid project payload.' });
        return;
      }
      const id = ensureSafeId(project.id || `proj_${crypto.randomBytes(6).toString('hex')}`);
      const payload: ProjectData = {
        ...project,
        id,
        name: String(project.name || 'Untitled Project').slice(0, 100),
        updatedAt: new Date().toISOString(),
      };
      const filePath = resolveConfinedPath(PROJECTS_DIR, `${id}.json`);
      await fsp.writeFile(filePath, JSON.stringify(payload, null, 2), 'utf-8');
      res.json({ project: payload });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/projects/:id', async (req, res) => {
    try {
      const id = ensureSafeId(req.params.id);
      const filePath = resolveConfinedPath(PROJECTS_DIR, `${id}.json`);
      await fsp.unlink(filePath);
      res.json({ deleted: id });
    } catch {
      res.status(404).json({ error: 'Project not found.' });
    }
  });

  // FFmpeg Rendering & Export
  app.post('/api/export', async (req, res) => {
    try {
      if (!ffmpegVersionInfo.available) {
        res.status(503).json({
          error: 'FFmpeg is not available in this server environment.',
        });
        return;
      }

      const config = req.body?.config as ExportConfig | undefined;
      const clips = req.body?.clips as
        | Array<{
            id: string;
            mediaId: string;
            name: string;
            trimStart: number;
            trimEnd: number;
            grade: ColorGrade;
            gradeEnabled: boolean;
          }>
        | undefined;

      if (!config || !Array.isArray(clips) || clips.length === 0) {
        res.status(400).json({ error: 'At least one timeline clip is required for export.' });
        return;
      }

      const records = await loadMediaIndex();
      const mediaMap = new Map(records.map((r) => [r.id, r]));

      // Validate all referenced media assets exist
      const resolvedClips = clips.map((c) => {
        const mediaId = ensureSafeId(c.mediaId);
        const media = mediaMap.get(mediaId);
        if (!media) {
          throw new Error(`Missing media asset for clip "${c.name}".`);
        }
        const trimStart = clamp(Number(c.trimStart) || 0, 0, Math.max(0, media.duration - 0.1));
        const trimEnd = clamp(
          Number(c.trimEnd) || media.duration,
          trimStart + 0.1,
          media.duration
        );
        return {
          ...c,
          media,
          trimStart,
          trimEnd,
          duration: Math.max(0.1, trimEnd - trimStart),
        };
      });

      const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
      const formatSpec = getFormatSpec(config.format, config.quality);
      const safeFileName = sanitizeDownloadName(config.outputName || 'ColorGrade_Export', formatSpec.ext);
      const outputDiskName = `${jobId}_${safeFileName.replace(/\s+/g, '_')}`;
      const outputPath = resolveConfinedPath(EXPORTS_DIR, outputDiskName);

      const firstMedia = resolvedClips[0].media;
      const targetRes = getResolutionTarget(config.resolution, firstMedia.width, firstMedia.height);
      const targetFps =
        config.fps === 'source'
          ? clamp(firstMedia.fps || 24, 12, 120)
          : clamp(Number(config.fps) || 24, 12, 120);

      const totalDurationSec = resolvedClips.reduce((acc, c) => acc + c.duration, 0);
      const anyClipHasAudio =
        config.includeAudio && resolvedClips.some((c) => c.media.hasAudio);

      const job: InternalExportJob = {
        id: jobId,
        outputName: safeFileName,
        format: config.format,
        status: 'queued',
        progress: 0,
        stage: 'Baking 33³ 3D LUTs',
        currentFrame: 0,
        fps: 0,
        elapsedSec: 0,
        createdAt: new Date().toISOString(),
        outputPath,
        tempLutPaths: [],
        startedAtMs: Date.now(),
      };
      exportJobs.set(jobId, job);

      // Respond immediately with job ID so client can track live render progress
      res.status(202).json({ job: serializeJob(job) });

      // Run FFmpeg asynchronously
      (async () => {
        try {
          const ffArgs: string[] = ['-y', '-threads', '2', '-progress', 'pipe:1', '-nostats'];
          const filterChains: string[] = [];
          const concatInputs: string[] = [];

          for (let i = 0; i < resolvedClips.length; i++) {
            const clip = resolvedClips[i];
            const srcPath = resolveConfinedPath(MEDIA_DIR, clip.media.fileName);

            // Fast accurate seeking per clip input
            ffArgs.push(
              '-ss',
              clip.trimStart.toFixed(4),
              '-t',
              clip.duration.toFixed(4),
              '-i',
              srcPath
            );

            const vFilters: string[] = [];

            if (clip.gradeEnabled && clip.grade) {
              // Bake exact unified 33x33x33 .cube LUT matching WebGL preview
              const lutFileName = `${jobId}_c${i}.cube`;
              const lutPath = resolveConfinedPath(LUTS_DIR, lutFileName);
              const cubeText = bakeGradeToCubeText(clip.grade, 33, `${jobId}_clip_${i}`);
              await fsp.writeFile(lutPath, cubeText, 'utf-8');
              job.tempLutPaths.push(lutPath);

              const escapedLutPath = lutPath.replace(/\\/g, '/').replace(/:/g, '\\:');
              vFilters.push(`lut3d=file='${escapedLutPath}':interp=trilinear`);

              // Spatial vignette matching preview intensity
              const vigAmount = clamp(Number(clip.grade.effects?.vignetteAmount) || 0, 0, 100);
              if (vigAmount > 0.5) {
                // FFmpeg vignette angle in radians (PI/5 ~ mild, PI/2.1 ~ heavy)
                const angle = (0.18 + (vigAmount / 100) * 1.15).toFixed(4);
                vFilters.push(`vignette=angle=${angle}:mode=forward`);
              }

              // Spatial organic film grain
              const grainAmount = clamp(Number(clip.grade.effects?.grainAmount) || 0, 0, 100);
              if (grainAmount > 0.5) {
                const strength = Math.max(1, Math.round((grainAmount / 100) * 28));
                vFilters.push(`noise=alls=${strength}:allf=t+u`);
              }
            }

            // Normalize scale, aspect ratio, SAR, frame rate, and pixel format for clean concat/encode
            vFilters.push(
              `scale=${targetRes.width}:${targetRes.height}:force_original_aspect_ratio=decrease`,
              `pad=${targetRes.width}:${targetRes.height}:(ow-iw)/2:(oh-ih)/2:black`,
              'setsar=1',
              `fps=${targetFps}`,
              `format=${formatSpec.pixFmt}`
            );

            filterChains.push(`[${i}:v]${vFilters.join(',')}[v${i}]`);

            if (anyClipHasAudio) {
              if (clip.media.hasAudio) {
                filterChains.push(
                  `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a${i}]`
                );
              } else {
                filterChains.push(
                  `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=0:${clip.duration.toFixed(4)},asetpts=PTS-STARTPTS[a${i}]`
                );
              }
              concatInputs.push(`[v${i}][a${i}]`);
            } else {
              concatInputs.push(`[v${i}]`);
            }
          }

          if (resolvedClips.length === 1) {
            // Single clip: skip concat overhead
            ffArgs.push('-filter_complex', filterChains.join(';'));
            ffArgs.push('-map', '[v0]');
            if (anyClipHasAudio) {
              ffArgs.push('-map', '[a0]');
            } else {
              ffArgs.push('-an');
            }
          } else {
            const concatFilter = anyClipHasAudio
              ? `${concatInputs.join('')}concat=n=${resolvedClips.length}:v=1:a=1[vout][aout]`
              : `${concatInputs.join('')}concat=n=${resolvedClips.length}:v=1:a=0[vout]`;
            filterChains.push(concatFilter);
            ffArgs.push('-filter_complex', filterChains.join(';'));
            ffArgs.push('-map', '[vout]');
            if (anyClipHasAudio) {
              ffArgs.push('-map', '[aout]');
            } else {
              ffArgs.push('-an');
            }
          }

          ffArgs.push(...formatSpec.videoArgs);
          if (anyClipHasAudio) {
            ffArgs.push(...formatSpec.audioArgs);
          }
          ffArgs.push(outputPath);

          job.status = 'rendering';
          job.stage = 'Rendering with FFmpeg';

          const proc = spawn('ffmpeg', ffArgs, { shell: false });
          job.process = proc;

          let stderrTail = '';
          let stdoutBuf = '';

          proc.stdout.on('data', (chunk) => {
            stdoutBuf += chunk.toString();
            const lines = stdoutBuf.split('\n');
            stdoutBuf = lines.pop() ?? '';

            for (const line of lines) {
              const eq = line.indexOf('=');
              if (eq === -1) continue;
              const key = line.slice(0, eq).trim();
              const val = line.slice(eq + 1).trim();

              if (key === 'frame') {
                const frameNum = parseInt(val, 10);
                if (Number.isFinite(frameNum)) job.currentFrame = frameNum;
              } else if (key === 'fps') {
                const f = parseFloat(val);
                if (Number.isFinite(f)) job.fps = Math.round(f * 10) / 10;
              } else if (key === 'out_time_us') {
                const us = parseInt(val, 10);
                if (Number.isFinite(us) && totalDurationSec > 0) {
                  const sec = us / 1_000_000;
                  job.progress = clamp(Math.round((sec / totalDurationSec) * 100), 0, 99);
                }
              }
              job.elapsedSec = Math.round(((Date.now() - job.startedAtMs) / 1000) * 10) / 10;
            }
          });

          proc.stderr.on('data', (chunk) => {
            stderrTail = (stderrTail + chunk.toString()).slice(-2000);
          });

          proc.on('close', async (code) => {
            job.process = undefined;
            job.elapsedSec = Math.round(((Date.now() - job.startedAtMs) / 1000) * 10) / 10;

            // Clean up temporary .cube LUT files
            for (const lutP of job.tempLutPaths) {
              await fsp.unlink(lutP).catch(() => {});
            }

            if (job.status === 'cancelled') {
              await fsp.unlink(outputPath).catch(() => {});
              return;
            }

            if (code === 0 && fs.existsSync(outputPath)) {
              const stat = await fsp.stat(outputPath);
              job.status = 'completed';
              job.progress = 100;
              job.stage = 'Render complete';
              job.fileSize = stat.size;
              job.downloadUrl = `/api/export/${job.id}/download`;
            } else {
              job.status = 'error';
              job.stage = 'Render failed';
              job.error =
                stderrTail
                  .split('\n')
                  .filter((l) => l.trim().length > 0)
                  .slice(-4)
                  .join(' | ') || `FFmpeg exited with code ${code}`;
              await fsp.unlink(outputPath).catch(() => {});
            }
          });

          proc.on('error', (err) => {
            job.status = 'error';
            job.stage = 'FFmpeg launch error';
            job.error = err.message;
          });
        } catch (err) {
          job.status = 'error';
          job.stage = 'Export preparation failed';
          job.error = (err as Error).message;
        }
      })();
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/export', (_req, res) => {
    const jobs = Array.from(exportJobs.values())
      .map(serializeJob)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ jobs });
  });

  app.get('/api/export/:jobId', (req, res) => {
    try {
      const jobId = ensureSafeId(req.params.jobId);
      const job = exportJobs.get(jobId);
      if (!job) {
        res.status(404).json({ error: 'Export job not found.' });
        return;
      }
      res.json({ job: serializeJob(job) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/export/:jobId/cancel', (req, res) => {
    try {
      const jobId = ensureSafeId(req.params.jobId);
      const job = exportJobs.get(jobId);
      if (!job) {
        res.status(404).json({ error: 'Export job not found.' });
        return;
      }
      if (job.status === 'rendering' || job.status === 'queued') {
        job.status = 'cancelled';
        job.stage = 'Cancelled by user';
        job.process?.kill('SIGTERM');
      }
      res.json({ job: serializeJob(job) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/export/:jobId/download', (req, res) => {
    try {
      const jobId = ensureSafeId(req.params.jobId);
      const job = exportJobs.get(jobId);
      if (!job || job.status !== 'completed' || !job.outputPath || !fs.existsSync(job.outputPath)) {
        res.status(404).json({ error: 'Rendered file not available.' });
        return;
      }
      res.download(job.outputPath, job.outputName);
    } catch {
      res.status(400).end();
    }
  });

  // Vite Dev Middleware or Static Production Build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { port: Number(process.env.HMR_PORT) || 24678 },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ColorGrade Studio running on http://localhost:${PORT}`);
  });
}

function serializeJob(job: InternalExportJob): ExportJob {
  return {
    id: job.id,
    outputName: job.outputName,
    format: job.format,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    currentFrame: job.currentFrame,
    fps: job.fps,
    elapsedSec: job.elapsedSec,
    fileSize: job.fileSize,
    downloadUrl: job.downloadUrl,
    error: job.error,
    createdAt: job.createdAt,
  };
}

startServer().catch((err) => {
  console.error('Failed to start ColorGrade server:', err);
  process.exit(1);
});
