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
