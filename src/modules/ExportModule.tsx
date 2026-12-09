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
            value={citationStyle}
            onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
            className="text-xs bg-white border border-[#E6E1EE] rounded-md px-3 py-2 text-[#2D2A32]"
          >
            <option value="APA">Style: APA (7th)</option>
            <option value="MLA">Style: MLA (9th)</option>
            <option value="Chicago">Style: Chicago (17th)</option>
            <option value="IEEE">Style: IEEE</option>
          </select>
        </div>
      </section>

      {statusMessage && (
        <div className="no-print text-xs text-[#2E6F52] bg-[#F1F8F4] px-5 py-3">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="no-print text-xs text-[#B43B4A] bg-[#FDF2F4] px-5 py-3">
          {errorMessage}
        </div>
      )}

      {/* Export Actions Grid */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 bg-[#E6E1EE] gap-px">
        {/* 1. Project & Printable PDF Reports */}
        <section className="bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#2D2A32]">Project &amp; Printable PDF Reports</h3>
            <p className="text-xs text-[#625C6C] mt-1 leading-relaxed">
              Compile project objectives, milestone status, experiments, highlighted findings, datasets, and bibliography into Markdown or a print-ready PDF report.
            </p>
            <div className="mt-2 font-mono text-[11px] text-[#8C8596] tabular-nums">
              Scope: {scopedProjects.length} project{scopedProjects.length === 1 ? '' : 's'} ·{' '}
              {scopedExperiments.length} experiments
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2EEF7]">
            <button
              type="button"
              onClick={() => {
                const md = generateProjectMarkdownReport(workspace, scope);
                downloadTextFile(`researchos-report-${scopeSlug}.md`, md, 'text/markdown;charset=utf-8');
                notify('Downloaded Markdown research report.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => setShowPrintPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {showPrintPreview ? 'Hide Print Report' : 'Printable PDF Report'}
            </button>
          </div>
        </section>

        {/* 2. Bibliography Files */}
        <section className="bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#2D2A32]">Bibliography &amp; Citation Exports</h3>
            <p className="text-xs text-[#625C6C] mt-1 leading-relaxed">
              Export references as standard BibTeX (.bib), Research Information Systems (.ris), or formatted {citationStyle} reference lists.
            </p>
            <div className="mt-2 font-mono text-[11px] text-[#8C8596] tabular-nums">
              {scopedRefs.length} reference entr{scopedRefs.length === 1 ? 'y' : 'ies'} ready
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2EEF7]">
            <button
              type="button"
              disabled={scopedRefs.length === 0}
              onClick={() => {
                downloadTextFile(`bibliography-${scopeSlug}.bib`, exportToBibTeX(scopedRefs));
                notify('Exported BibTeX (.bib) file.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              BibTeX (.bib)
            </button>
            <button
              type="button"
              disabled={scopedRefs.length === 0}
              onClick={() => {
                downloadTextFile(`bibliography-${scopeSlug}.ris`, exportToRIS(scopedRefs));
                notify('Exported RIS (.ris) file.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              RIS (.ris)
            </button>
            <button
              type="button"
              disabled={scopedRefs.length === 0}
              onClick={() => {
                const txt = scopedRefs.map((r, i) => formatCitation(r, citationStyle, i + 1)).join('\n\n');
                downloadTextFile(`bibliography-${citationStyle.toLowerCase()}-${scopeSlug}.txt`, txt);
                notify(`Exported ${citationStyle} formatted bibliography.`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {citationStyle} (.txt)
            </button>
          </div>
        </section>

        {/* 3. Research Notes & Experiment Data */}
        <section className="bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#2D2A32]">Notes, Experiments &amp; Datasets</h3>
            <p className="text-xs text-[#625C6C] mt-1 leading-relaxed">
              Export Markdown notebooks, structured experiment protocols/results, and tabular datasets for external archival or peer-review deposits.
            </p>
            <div className="mt-2 font-mono text-[11px] text-[#8C8596] tabular-nums">
              {scopedNotes.length} notes · {scopedExperiments.length} experiments · {scopedDatasets.length} datasets
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2EEF7]">
            <button
              type="button"
              disabled={scopedNotes.length === 0}
              onClick={() => {
                const md = scopedNotes
                  .map((n) => `# ${n.title}\nUpdated: ${n.updatedAt}\n\n${n.content}`)
                  .join('\n\n---\n\n');
                downloadTextFile(`research-notes-${scopeSlug}.md`, md, 'text/markdown;charset=utf-8');
                notify('Exported Markdown research notes bundle.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Notes (.md)
            </button>
            <button
              type="button"
              disabled={scopedExperiments.length === 0}
              onClick={() => {
                downloadTextFile(
                  `experiments-${scopeSlug}.json`,
                  JSON.stringify(scopedExperiments, null, 2),
                  'application/json;charset=utf-8'
                );
                notify('Exported experiments JSON.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Experiments (.json)
            </button>
            {scopedDatasets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const first = scopedDatasets[0];
                  downloadTextFile(
                    first.name.replace(/\.(csv|json)$/i, '') + '.csv',
                    exportToCSV(first.columns, first.rows),
                    'text/csv;charset=utf-8'
                  );
                  notify(`Exported ${first.name} as CSV.`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Primary Dataset (.csv)
              </button>
            )}
          </div>
        </section>

        {/* 4. Local JSON Storage Backup & Restore */}
        <section className="bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#2D2A32]">Local JSON Workspace Archive</h3>
            <p className="text-xs text-[#625C6C] mt-1 leading-relaxed">
              ResearchOS persists all records to local JSON files and browser storage without a database. Download a full snapshot or restore from a previous JSON archive.
            </p>
            <div className="mt-2 font-mono text-[11px] text-[#8C8596] tabular-nums">
              Last updated {formatShortDate(workspace.updatedAt)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2EEF7]">
            <button
              type="button"
              onClick={() => {
                downloadTextFile(
                  `researchos-backup-${new Date().toISOString().slice(0, 10)}.json`,
                  JSON.stringify(workspace, null, 2),
                  'application/json;charset=utf-8'
                );
                notify('Downloaded complete local JSON workspace backup.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Full Backup (.json)
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E6E1EE] rounded-md hover:border-[#5E4B8B] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Restore JSON
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleRestoreBackup(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="button"
              onClick={async () => {
                await onResetWorkspace('seed');
                notify('Restored sample academic dataset.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#625C6C] border border-[#E6E1EE] rounded-md hover:text-[#2D2A32] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sample Data
            </button>
          </div>
        </section>
      </div>

