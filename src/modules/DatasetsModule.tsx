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
      {
        module: 'datasets',
        action: `Imported ${importFormat.toUpperCase()} dataset`,
        entityTitle: dataset.name,
        projectId: dataset.projectId,
      }
    );

    setSelectedId(dataset.id);
    setShowImportModal(false);
    setImportName('');
    setImportDescription('');
    setImportRaw('');
    setImportError(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 w-full divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] bg-white min-h-[calc(100vh-145px)] items-stretch">
      {/* Left Dataset Selector */}
      <aside className="lg:col-span-3 bg-white overflow-hidden">
        <div className="p-4 border-b border-[#E6E1EE] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#625C6C]">Datasets ({workspace.datasets.length})</h2>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5E4B8B] hover:text-[#382A58] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Import
          </button>
        </div>

        {workspace.datasets.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs text-[#625C6C] mb-3">No datasets imported yet.</p>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="px-3 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md cursor-pointer"
            >
              Import CSV / JSON
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E1EE]">
            {workspace.datasets.map((ds) => {
              const active = ds.id === selectedDataset?.id;
              return (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => setSelectedId(ds.id)}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#F5F2FA]' : 'hover:bg-[#FAF8FD]'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold text-[#2D2A32] truncate">{ds.name}</div>
                  <div className="mt-1 text-[11px] text-[#625C6C] font-mono tabular-nums">
                    {ds.rows.length} rows · {ds.columns.length} cols · {ds.sourceFormat.toUpperCase()}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right Dataset Explorer & Statistics */}
      <section className="lg:col-span-9 divide-y divide-[#E6E1EE] bg-white">
        {!selectedDataset ? (
          <div className="bg-white p-12 text-center">
            <p className="text-sm font-medium text-[#2D2A32]">Select or import a dataset</p>
            <p className="text-xs text-[#625C6C] mt-1 mb-4">
              Import CSV or JSON tables to preview records, sort columns, compute descriptive statistics, and export subsets.
            </p>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              Import CSV / JSON
            </button>
          </div>
        ) : (
          <>
            {/* Dataset Header */}
            <div className="bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#625C6C] font-mono tabular-nums">
                    <span>{selectedDataset.sourceFormat.toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedDataset.rows.length} records</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedDataset.columns.length} columns</span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {formatShortDate(selectedDataset.updatedAt)}</span>
                  </div>
                  <h2 className="font-mono text-lg font-semibold text-[#2D2A32] mt-1">
                    {selectedDataset.name}
                  </h2>
                  <p className="text-xs text-[#625C6C] mt-1">{selectedDataset.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        selectedDataset.name.replace(/\.(csv|json)$/i, '') + '_processed.csv',
                        exportToCSV(selectedDataset.columns, processedRows),
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        selectedDataset.name.replace(/\.(csv|json)$/i, '') + '_processed.json',
                        JSON.stringify(processedRows, null, 2),
                        'application/json;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    aria-label="Delete dataset"
                    onClick={() => {
                      onUpdateWorkspace(
                        (prev) => ({
                          ...prev,
                          datasets: prev.datasets.filter((d) => d.id !== selectedDataset.id),
                        }),
                        {
                          module: 'datasets',
                          action: 'Deleted dataset',
                          entityTitle: selectedDataset.name,
                        }
                      );
                      setSelectedId(null);
                    }}
                    className="p-1.5 border border-[#E6E1EE] rounded-md text-[#8C8596] hover:text-[#B43B4A] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E6E1EE]">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setActiveTab('records')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      activeTab === 'records' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    Data Preview ({processedRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('stats')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      activeTab === 'stats' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    Descriptive Statistics
                  </button>
                </div>

                {activeTab === 'records' && (
                  <div className="relative w-64">
                    <Search className="w-3.5 h-3.5 text-[#8C8596] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rowSearch}
                      onChange={(e) => {
                        setRowSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Filter records..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md focus:outline-none focus:border-[#5E4B8B]"
                    />
                  </div>
                )}
              </div>
            </div>

            {activeTab === 'records' ? (
              <div className="bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F7] border-b border-[#E6E1EE] text-[#625C6C]">
                        <th className="py-2.5 px-3 font-mono font-medium w-10">#</th>
                        {selectedDataset.columns.map((col) => (
                          <th key={col} className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                if (sortCol === col) {
                                  setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                                } else {
                                  setSortCol(col);
                                  setSortDir('asc');
                                }
                              }}
                              className="inline-flex items-center gap-1 hover:text-[#2D2A32] cursor-pointer"
                            >
                              {col}
                              <ArrowUpDown className="w-3 h-3 text-[#8C8596]" />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7]">
                      {pagedRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#FAF8FD]">
                          <td className="py-2 px-3 font-mono tabular-nums text-[#8C8596]">
                            {(Math.min(page, totalPages) - 1) * pageSize + idx + 1}
                          </td>
                          {selectedDataset.columns.map((col) => {
                            const val = row[col];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={col}
                                className={`py-2 px-3 whitespace-nowrap ${
                                  isNum ? 'font-mono tabular-nums text-[#2D2A32]' : 'text-[#2D2A32]'
                                }`}
                              >
                                {val === null || val === undefined ? (
                                  <span className="text-[#8C8596] italic">null</span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-[#E6E1EE] flex items-center justify-between text-xs text-[#625C6C]">
                  <span className="font-mono tabular-nums">
                    Rows {pagedRows.length} of {processedRows.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Rows per page"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                      }}
                      className="bg-[#FAF9F7] border border-[#E6E1EE] rounded px-1.5 py-0.5 text-xs"
                    >
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                      <option value={100}>100 / page</option>
                    </select>
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-2 py-0.5 border border-[#E6E1EE] rounded disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <span className="font-mono tabular-nums">
                      {Math.min(page, totalPages)}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-2 py-0.5 border border-[#E6E1EE] rounded disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#E6E1EE]">
                {/* Summary Statistics Table */}
                <div className="bg-white overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F7] border-b border-[#E6E1EE] text-[#625C6C]">
                        <th className="py-2.5 px-3 font-semibold">Column</th>
                        <th className="py-2.5 px-3 font-semibold">Type</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Count</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Missing</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Mean</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Median</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Std Dev</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Min / Max</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7]">
                      {statsList.map((st) => {
                        const isFocused = activeStat?.column === st.column;
                        return (
                          <tr
                            key={st.column}
                            onClick={() => setSelectedStatCol(st.column)}
                            className={`cursor-pointer transition-colors ${
                              isFocused ? 'bg-[#F5F2FA]' : 'hover:bg-[#FAF8FD]'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#5E4B8B]">
                              {st.column}
                            </td>
                            <td className="py-2.5 px-3 capitalize text-[#625C6C]">{st.type}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">{st.count}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">{st.missing}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                              {st.mean !== undefined ? st.mean.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                              {st.median !== undefined ? st.median.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                              {st.stdDev !== undefined ? st.stdDev.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                              {st.min !== undefined && st.max !== undefined
                                ? `${st.min.toFixed(2)} / ${st.max.toFixed(2)}`
                                : `${st.unique} unique`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Column Distribution Histogram */}
                {activeStat && distChartConfig && (
                  <div className="bg-white p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#2D2A32]">
                          Distribution: <span className="font-mono text-[#5E4B8B]">{activeStat.column}</span>
                        </h3>
                        <p className="text-xs text-[#625C6C]">
                          {activeStat.type === 'numeric'
                            ? `Q1: ${activeStat.q1?.toFixed(2)} · Median: ${activeStat.median?.toFixed(2)} · Q3: ${activeStat.q3?.toFixed(2)} · Variance: ${activeStat.variance?.toFixed(2)}`
                            : `Top categorical values across ${activeStat.unique} distinct labels.`}
                        </p>
                      </div>
                    </div>
                    <ChartCanvas
                      config={distChartConfig}
                      height={220}
                      ariaLabel={`Distribution chart for column ${activeStat.column}`}
                    />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Import CSV / JSON Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-[#2D2A32]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import Dataset"
        >
          <div className="bg-white border border-[#E6E1EE] rounded-lg w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E1EE]">
              <h2 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                Import CSV or JSON Dataset
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="text-[#8C8596] hover:text-[#2D2A32] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportDataset} className="space-y-4">
              {importError && (
                <div className="text-xs text-[#B43B4A] bg-[#FDF2F4] border border-[#F1C9CF] rounded-md px-3 py-2">
                  {importError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F5F2FA] border border-[#E6E1EE] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setImportFormat('csv')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      importFormat === 'csv' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    CSV (.csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportFormat('json')}
                    className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      importFormat === 'json' ? 'bg-white text-[#2D2A32] shadow-xs' : 'text-[#625C6C]'
                    }`}
                  >
                    JSON (.json)
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FAF9F7] border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Select File
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      setImportRaw(txt);
                      if (!importName.trim()) setImportName(file.name);
                      if (file.name.toLowerCase().endsWith('.json')) setImportFormat('json');
                      if (file.name.toLowerCase().endsWith('.csv')) setImportFormat('csv');
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Dataset Filename</label>
                  <input
                    type="text"
                    value={importName}
                    onChange={(e) => setImportName(e.target.value)}
                    placeholder="assay_measurements.csv"
                    className="w-full text-sm font-mono bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#625C6C] mb-1">Linked Project</label>
                  <select
                    value={importProjectId}
                    onChange={(e) => setImportProjectId(e.target.value)}
                    className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                  >
                    <option value="">None</option>
                    {workspace.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#625C6C] mb-1">Description</label>
                <input
                  type="text"
                  value={importDescription}
                  onChange={(e) => setImportDescription(e.target.value)}
                  placeholder="Experimental cohort, units, or preprocessing notes..."
                  className="w-full text-sm bg-[#FAF9F7] border border-[#E6E1EE] rounded-md px-3 py-2"
                />
              </div>

              <textarea
                rows={7}
                value={importRaw}
                onChange={(e) => setImportRaw(e.target.value)}
                placeholder={
                  importFormat === 'csv'
                    ? 'sample_id,group,concentration_mg,response_pct\nS01,Control,0.0,12.4\nS02,Treated,5.0,34.8'
                    : '[{"sample_id": "S01", "group": "Control", "response_pct": 12.4}]'
                }
                className="w-full font-mono text-xs bg-[#FAF9F7] border border-[#E6E1EE] rounded-md p-3 focus:outline-none focus:border-[#5E4B8B]"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
                >
                  Parse &amp; Import Dataset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
