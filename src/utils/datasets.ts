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

  const rows: DatasetRecord[] = objects.map((obj) => {
    const rec: DatasetRecord = {};
    columns.forEach((col) => {
      const val = obj[col];
      if (val === undefined || val === null) {
        rec[col] = null;
      } else if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'string') {
        rec[col] = val;
      } else {
        rec[col] = JSON.stringify(val);
      }
    });
    return rec;
  });

  return { columns, rows };
}

export function exportToCSV(columns: string[], rows: DatasetRecord[]): string {
  const escape = (val: DatasetCellValue): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = columns.map((c) => escape(c)).join(',');
  const body = rows.map((row) => columns.map((c) => escape(row[c])).join(',')).join('\n');
  return `${header}\n${body}`;
}

export function computeColumnStatsLocal(columns: string[], rows: DatasetRecord[]): ColumnStatistics[] {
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
        return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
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

    const freq = new Map<string, number>();
    for (const v of nonEmpty) {
      const k = String(v);
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
    const topValues = Array.from(freq.entries())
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
