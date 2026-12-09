import { useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Upload } from 'lucide-react';
import type { CitationStyle, WorkspaceData } from '../types/research.ts';
import { exportToBibTeX, exportToRIS, formatCitation } from '../utils/citations.ts';
import { exportToCSV } from '../utils/datasets.ts';
import {
  computeProjectProgress,
  downloadTextFile,
  extractHighlightedFindings,
  formatShortDate,
  generateProjectMarkdownReport,
} from '../utils/workspaceHelpers.ts';

interface ExportModuleProps {
  workspace: WorkspaceData;
  onReplaceWorkspace: (next: WorkspaceData) => Promise<void>;
  onResetWorkspace: (mode: 'seed' | 'empty') => Promise<void>;
}

export function ExportModule({
  workspace,
  onReplaceWorkspace,
  onResetWorkspace,
}: ExportModuleProps) {
  const [scope, setScope] = useState<'all' | string>('all');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('APA');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const scopedProjects = useMemo(
    () => (scope === 'all' ? workspace.projects : workspace.projects.filter((p) => p.id === scope)),
    [workspace.projects, scope]
  );

  const scopedRefs = useMemo(
    () => (scope === 'all' ? workspace.references : workspace.references.filter((r) => r.projectId === scope)),
    [workspace.references, scope]
  );

  const scopedNotes = useMemo(
    () => (scope === 'all' ? workspace.notes : workspace.notes.filter((n) => n.projectId === scope)),
    [workspace.notes, scope]
  );

  const scopedExperiments = useMemo(
    () => (scope === 'all' ? workspace.experiments : workspace.experiments.filter((e) => e.projectId === scope)),
    [workspace.experiments, scope]
  );

  const scopedDatasets = useMemo(
    () => (scope === 'all' ? workspace.datasets : workspace.datasets.filter((d) => d.projectId === scope)),
    [workspace.datasets, scope]
  );

  const notify = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleRestoreBackup = async (file: File | null) => {
    if (!file) return;
    setErrorMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceData;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !Array.isArray(parsed.projects) ||
        !Array.isArray(parsed.papers) ||
        !Array.isArray(parsed.references) ||
        !Array.isArray(parsed.notes)
      ) {
        throw new Error('Selected JSON file is not a valid ResearchOS workspace backup.');
      }
      await onReplaceWorkspace(parsed);
      notify(`Restored ResearchOS workspace backup (${parsed.projects.length} projects).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to parse JSON backup.');
    }
  };

  const scopeSlug =
    scope === 'all'
      ? 'all-projects'
      : (workspace.projects.find((p) => p.id === scope)?.code || 'project').toLowerCase();

  return (
    <div className="w-full bg-white divide-y divide-[#E6E1EE]">
      {/* Scope Bar */}
      <section className="no-print bg-[#FAF9F7] px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#2D2A32]">Export Scope &amp; Formatting</h2>
          <p className="text-xs text-[#625C6C] mt-0.5">
            Filter exports to a single research project or package your entire local JSON workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Export project scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="text-xs bg-white border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
          >
            <option value="all">Entire Workspace ({workspace.projects.length} projects)</option>
            {workspace.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Bibliography citation style"
