import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createEmptyWorkspace, createSeedWorkspace } from './src/data/seedData.ts';
import type { ColumnStatistics, DatasetRecord, WorkspaceData } from './src/types/research.ts';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'researchos-store.json');

function ensureStorageDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function readWorkspace(): WorkspaceData {
  ensureStorageDirs();
  if (!fs.existsSync(STORE_PATH)) {
    const seeded = createSeedWorkspace();
    writeWorkspaceAtomic(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceData;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) {
      throw new Error('Malformed store file');
    }
    return parsed;
  } catch {
    const seeded = createSeedWorkspace();
    writeWorkspaceAtomic(seeded);
    return seeded;
  }
}

function writeWorkspaceAtomic(data: WorkspaceData): void {
  ensureStorageDirs();
  const tmpPath = path.resolve(DATA_DIR, `researchos-store.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function isValidWorkspacePayload(body: unknown): body is WorkspaceData {
  if (!body || typeof body !== 'object') return false;
  const candidate = body as Record<string, unknown>;
  return (
    Array.isArray(candidate.projects) &&
    Array.isArray(candidate.collections) &&
    Array.isArray(candidate.papers) &&
    Array.isArray(candidate.references) &&
    Array.isArray(candidate.notes) &&
    Array.isArray(candidate.experiments) &&
    Array.isArray(candidate.datasets) &&
    Array.isArray(candidate.activities)
  );
}

function computeDatasetStatistics(columns: string[], rows: DatasetRecord[]): ColumnStatistics[] {
  return columns.map((col) => {
    const values = rows.map((r) => r[col]);
    const nonEmpty = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    const missing = rows.length - nonEmpty.length;
    const uniqueSet = new Set(nonEmpty.map((v) => String(v)));

    const numericValues = nonEmpty
      .map((v) => (typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''))))
      .filter((n) => Number.isFinite(n));

    const isNumeric = nonEmpty.length > 0 && numericValues.length / nonEmpty.length >= 0.8;

    if (isNumeric && numericValues.length > 0) {
      const sorted = [...numericValues].sort((a, b) => a - b);
      const count = sorted.length;
      const mean = sorted.reduce((acc, n) => acc + n, 0) / count;
      const variance = sorted.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (count > 1 ? count - 1 : 1);
      const stdDev = Math.sqrt(variance);
      const percentile = (p: number) => {
        const idx = (count - 1) * p;
        const lo = Math.floor(idx);
        const hi = Math.ceil(idx);
        if (lo === hi) return sorted[lo];
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
      };
      const min = sorted[0];
      const max = sorted[count - 1];
      const binCount = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(count))));
      const span = max - min || 1;
      const step = span / binCount;
      const histogram = Array.from({ length: binCount }, (_, idx) => {
        const start = min + idx * step;
        const end = idx === binCount - 1 ? max : min + (idx + 1) * step;
        const binItems = sorted.filter((v) =>
          idx === binCount - 1 ? v >= start && v <= end : v >= start && v < end
        );
        return {
          label: `${start.toFixed(1)}–${end.toFixed(1)}`,
          count: binItems.length,
        };
      });

      return {
        column: col,
        type: 'numeric',
        count,
        missing,
        unique: uniqueSet.size,
        mean: Number(mean.toFixed(4)),
        median: Number(percentile(0.5).toFixed(4)),
        stdDev: Number(stdDev.toFixed(4)),
        variance: Number(variance.toFixed(4)),
        min: Number(min.toFixed(4)),
        q1: Number(percentile(0.25).toFixed(4)),
        q3: Number(percentile(0.75).toFixed(4)),
        max: Number(max.toFixed(4)),
        histogram,
      };
    }

    const freqMap = new Map<string, number>();
    for (const v of nonEmpty) {
      const key = String(v);
      freqMap.set(key, (freqMap.get(key) ?? 0) + 1);
    }
    const topValues = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([value, count]) => ({ value, count }));

    return {
      column: col,
      type: 'categorical',
      count: nonEmpty.length,
      missing,
      unique: uniqueSet.size,
      topValues,
    };
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: 'local-json' });
  });

  app.get('/api/workspace', (_req, res) => {
    try {
      const data = readWorkspace();
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Failed to read local JSON workspace store.' });
    }
  });

  app.put('/api/workspace', (req, res) => {
    if (!isValidWorkspacePayload(req.body)) {
      res.status(400).json({ error: 'Invalid workspace payload structure.' });
      return;
    }
    try {
      const next: WorkspaceData = {
        ...req.body,
        version: typeof req.body.version === 'number' ? req.body.version : 1,
        updatedAt: new Date().toISOString(),
      };
      writeWorkspaceAtomic(next);
      res.json({ ok: true, updatedAt: next.updatedAt });
    } catch {
      res.status(500).json({ error: 'Failed to write local JSON workspace store.' });
    }
  });

  app.post('/api/workspace/reset', (req, res) => {
    const mode = req.body && typeof req.body === 'object' && req.body.mode === 'empty' ? 'empty' : 'seed';
    try {
      const next = mode === 'empty' ? createEmptyWorkspace() : createSeedWorkspace();
      writeWorkspaceAtomic(next);
      res.json(next);
    } catch {
      res.status(500).json({ error: 'Failed to reset local workspace.' });
    }
  });

  app.post('/api/uploads/pdf', (req, res) => {
    const body = req.body as { fileName?: unknown; base64Data?: unknown } | null;
    if (!body || typeof body.fileName !== 'string' || typeof body.base64Data !== 'string') {
      res.status(400).json({ error: 'fileName and base64Data strings are required.' });
      return;
    }

    const stripped = body.base64Data.replace(/^data:application\/pdf;base64,/, '').trim();
    const buffer = Buffer.from(stripped, 'base64');

    if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
      res.status(400).json({ error: 'PDF file must be non-empty and under 15 MB.' });
      return;
    }

    // Validate PDF magic header (%PDF-)
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      res.status(400).json({ error: 'Uploaded file does not appear to be a valid PDF document.' });
      return;
    }

    try {
      ensureStorageDirs();
      const fileId = `pdf_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
      const safeOriginal = path.basename(body.fileName).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || 'document.pdf';
      const targetPath = path.resolve(UPLOADS_DIR, `${fileId}.pdf`);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
      res.json({
        pdfFileId: fileId,
        pdfFileName: safeOriginal,
        pdfSizeBytes: buffer.length,
        url: `/api/uploads/${fileId}`,
      });
    } catch {
      res.status(500).json({ error: 'Failed to store PDF document.' });
    }
  });

  app.get('/api/uploads/:fileId', (req, res) => {
    const { fileId } = req.params;
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(fileId)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, `${fileId}.pdf`);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'PDF document not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileId}.pdf"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(targetPath).pipe(res);
  });

  app.post('/api/datasets/stats', (req, res) => {
    const body = req.body as { columns?: unknown; rows?: unknown } | null;
    if (!body || !Array.isArray(body.columns) || !Array.isArray(body.rows)) {
      res.status(400).json({ error: 'columns and rows arrays are required.' });
      return;
    }
    const safeColumns = body.columns.filter((c): c is string => typeof c === 'string').slice(0, 100);
    const safeRows = body.rows
      .filter((r): r is DatasetRecord => Boolean(r) && typeof r === 'object' && !Array.isArray(r))
      .slice(0, 50000);
    const stats = computeDatasetStatistics(safeColumns, safeRows);
    res.json({ stats });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
    console.log(`ResearchOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ResearchOS server:', err);
  process.exit(1);
});
