import type { ColumnStatistics, DatasetCellValue, DatasetRecord } from '../types/research.ts';

function inferCellValue(raw: string): DatasetCellValue {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'na' || trimmed.toLowerCase() === 'n/a') {
    return null;
  }
  if (trimmed.toLowerCase() === 'true') return true;
  if (trimmed.toLowerCase() === 'false') return false;
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

export function parseCSV(text: string): { columns: string[]; rows: DatasetRecord[]; error?: string } {
  const cleaned = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleaned) {
    return { columns: [], rows: [], error: 'CSV input is empty.' };
  }

  const parsedLines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      parsedLines.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }
  currentRow.push(currentField);
  parsedLines.push(currentRow);

  const nonEmptyLines = parsedLines.filter((line) => line.some((c) => c.trim() !== ''));
  if (nonEmptyLines.length < 2) {
    return { columns: [], rows: [], error: 'CSV must include a header row and at least one data row.' };
  }

  const rawHeaders = nonEmptyLines[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
  const seen = new Map<string, number>();
  const columns = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const rows: DatasetRecord[] = nonEmptyLines.slice(1).map((line) => {
    const record: DatasetRecord = {};
    columns.forEach((col, idx) => {
      record[col] = inferCellValue(line[idx] ?? '');
    });
    return record;
  });

  return { columns, rows };
}

export function parseJSONDataset(text: string): { columns: string[]; rows: DatasetRecord[]; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { columns: [], rows: [], error: 'Invalid JSON syntax. Provide an array of objects or { "data": [...] }.' };
  }

  let items: unknown[];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const arrayField = Object.values(obj).find((v) => Array.isArray(v));
    if (!arrayField || !Array.isArray(arrayField)) {
      return { columns: [], rows: [], error: 'JSON must be an array of record objects.' };
    }
    items = arrayField;
  } else {
    return { columns: [], rows: [], error: 'JSON must contain an array of record objects.' };
  }

  const objects = items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item));
  if (objects.length === 0) {
    return { columns: [], rows: [], error: 'No valid record objects found in JSON payload.' };
  }

  const columnSet = new Set<string>();
  objects.forEach((obj) => {
    Object.keys(obj).forEach((k) => columnSet.add(k));
  });
  const columns = Array.from(columnSet);
