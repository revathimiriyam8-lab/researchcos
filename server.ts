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
