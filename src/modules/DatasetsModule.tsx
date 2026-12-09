import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type {
  ActivityItem,
  ColumnStatistics,
  Dataset,
  WorkspaceData,
} from '../types/research.ts';
import {
  computeColumnStatsLocal,
  exportToCSV,
  parseCSV,
  parseJSONDataset,
} from '../utils/datasets.ts';
import { downloadTextFile, formatShortDate, uid } from '../utils/workspaceHelpers.ts';

interface DatasetsModuleProps {
  workspace: WorkspaceData;
  initialDatasetId?: string;
  openCreateTrigger?: number;
  onUpdateWorkspace: (
    updater: (prev: WorkspaceData) => WorkspaceData,
    activity?: Omit<ActivityItem, 'id' | 'timestamp'>
  ) => void;
}

export function DatasetsModule({
  workspace,
  initialDatasetId,
  openCreateTrigger,
  onUpdateWorkspace,
}: DatasetsModuleProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDatasetId || workspace.datasets[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<'records' | 'stats'>('records');
  const [rowSearch, setRowSearch] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedStatCol, setSelectedStatCol] = useState<string | null>(null);
  const [serverStats, setServerStats] = useState<ColumnStatistics[] | null>(null);

  // Import modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importName, setImportName] = useState('');
  const [importProjectId, setImportProjectId] = useState('');
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importDescription, setImportDescription] = useState('');
  const [importRaw, setImportRaw] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDatasetId) setSelectedId(initialDatasetId);
  }, [initialDatasetId]);

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      setShowImportModal(true);
    }
  }, [openCreateTrigger]);

  const selectedDataset = useMemo(
    () => workspace.datasets.find((d) => d.id === selectedId) || null,
    [workspace.datasets, selectedId]
  );

  // Reset sorting/pagination when changing dataset
  useEffect(() => {
    setRowSearch('');
    setSortCol(null);
    setPage(1);
    setSelectedStatCol(selectedDataset?.columns[0] || null);
  }, [selectedDataset?.id, selectedDataset?.columns]);

  // Request server-side descriptive stats with local fallback
  useEffect(() => {
    if (!selectedDataset) {
      setServerStats(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/datasets/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            columns: selectedDataset.columns,
            rows: selectedDataset.rows,
          }),
        });
        if (!res.ok) throw new Error('Stats request failed');
        const payload = (await res.json()) as { stats?: ColumnStatistics[] };
        if (active && Array.isArray(payload.stats)) {
          setServerStats(payload.stats);
        }
      } catch {
        if (active) {
          setServerStats(computeColumnStatsLocal(selectedDataset.columns, selectedDataset.rows));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedDataset]);

  const statsList = useMemo(() => {
    if (!selectedDataset) return [];
    return serverStats || computeColumnStatsLocal(selectedDataset.columns, selectedDataset.rows);
  }, [selectedDataset, serverStats]);

  const processedRows = useMemo(() => {
    if (!selectedDataset) return [];
    const q = rowSearch.trim().toLowerCase();
    let rows = selectedDataset.rows;
    if (q) {
      rows = rows.filter((row) =>
        selectedDataset.columns.some((col) => String(row[col] ?? '').toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      rows = [...rows].sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        const an = Number(av);
        const bn = Number(bv);
        const cmp =
          Number.isFinite(an) && Number.isFinite(bn)
            ? an - bn
            : String(av).localeCompare(String(bv));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [selectedDataset, rowSearch, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const pagedRows = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return processedRows.slice(start, start + pageSize);
  }, [processedRows, page, pageSize, totalPages]);

  const activeStat = useMemo(
    () => statsList.find((s) => s.column === selectedStatCol) || statsList[0] || null,
    [statsList, selectedStatCol]
  );

  const distChartConfig = useMemo<ChartConfiguration | null>(() => {
    if (!activeStat) return null;
    if (activeStat.type === 'numeric' && activeStat.histogram) {
      return {
        type: 'bar',
        data: {
          labels: activeStat.histogram.map((b) => b.label),
          datasets: [
            {
              label: `${activeStat.column} Frequency`,
              data: activeStat.histogram.map((b) => b.count),
              backgroundColor: '#5E4B8B',
              borderRadius: 4,
            },
          ],
        },
        options: {
          plugins: { legend: { display: false } },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#625C6C', font: { family: '"IBM Plex Mono", monospace', size: 10 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: '#EFEBF4' },
              ticks: { color: '#625C6C', precision: 0, font: { family: '"IBM Plex Mono", monospace', size: 11 } },
            },
          },
        },
      };
    }
    if (activeStat.topValues && activeStat.topValues.length > 0) {
      return {
        type: 'bar',
        data: {
          labels: activeStat.topValues.map((t) => t.value),
          datasets: [
            {
              label: `${activeStat.column} Count`,
              data: activeStat.topValues.map((t) => t.count),
              backgroundColor: '#7E6BA8',
              borderRadius: 4,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          plugins: { legend: { display: false } },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: '#EFEBF4' },
              ticks: { color: '#625C6C', precision: 0, font: { family: '"IBM Plex Mono", monospace', size: 11 } },
            },
            y: {
              grid: { display: false },
              ticks: { color: '#2D2A32', font: { size: 11 } },
            },
          },
        },
      };
    }
    return null;
  }, [activeStat]);

  const handleImportDataset = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    if (!importRaw.trim()) {
      setImportError('Upload or paste CSV or JSON data before importing.');
      return;
    }

    const parsed =
      importFormat === 'csv' ? parseCSV(importRaw) : parseJSONDataset(importRaw);
    if (parsed.error || parsed.columns.length === 0) {
      setImportError(parsed.error || 'Could not parse dataset.');
      return;
    }

    const now = new Date().toISOString();
    const dataset: Dataset = {
      id: uid('ds'),
      name:
        importName.trim() ||
        `dataset_${workspace.datasets.length + 1}.${importFormat}`,
      projectId: importProjectId || null,
      sourceFormat: importFormat,
      description: importDescription.trim() || `Imported ${importFormat.toUpperCase()} dataset.`,
      columns: parsed.columns,
      rows: parsed.rows,
      createdAt: now,
      updatedAt: now,
    };

    onUpdateWorkspace(
      (prev) => ({ ...prev, datasets: [dataset, ...prev.datasets] }),
