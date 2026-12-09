import { useState } from 'react';
import { ArrowRight, BookOpen, FlaskConical } from 'lucide-react';
import type { ModuleId, WorkspaceData } from '../types/research.ts';
import { computeProjectProgress, formatShortDate } from '../utils/workspaceHelpers.ts';

interface LandingPageProps {
  workspace: WorkspaceData;
  onEnterWorkspace: (module?: ModuleId, focusId?: string) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_academic_workbench_1796709376756.jpg';
const LITERATURE_IMAGE = '/src/assets/images/feature_literature_archive_1796709376342.jpg';
const LAB_IMAGE = '/src/assets/images/feature_scientific_lab_1796709377279.jpg';

const MODULE_DIRECTORY: Array<{
  num: string;
  id: ModuleId;
  title: string;
  summary: string;
  metricLabel: (w: WorkspaceData) => string;
}> = [
  {
    num: '01.',
    id: 'dashboard',
    title: 'Research Dashboard',
    summary: 'Track active projects, recent literature, upcoming deadlines, and chronological lab activity.',
    metricLabel: (w) => `${w.activities.length} logged events`,
  },
  {
    num: '02.',
    id: 'projects',
    title: 'Project Management',
    summary: 'Define objectives, manage research stages and milestones, assign tasks, and open dedicated workspaces.',
    metricLabel: (w) => `${w.projects.length} research projects`,
  },
  {
    num: '03.',
    id: 'library',
    title: 'Research Library',
    summary: 'Import PDF manuscripts, curate collections, search authors or keywords, and record page annotations.',
    metricLabel: (w) => `${w.papers.length} indexed papers`,
  },
  {
    num: '04.',
    id: 'references',
    title: 'Reference Manager',
    summary: 'Format citations in APA, MLA, Chicago, or IEEE and exchange bibliographies via BibTeX and RIS.',
    metricLabel: (w) => `${w.references.length} citations`,
  },
  {
    num: '05.',
    id: 'notes',
    title: 'Research Notes',
    summary: 'Write Markdown notes with highlighted findings, cross-linked backlinks, and continuous local autosave.',
    metricLabel: (w) => `${w.notes.length} research notes`,
  },
  {
    num: '06.',
    id: 'experiments',
    title: 'Experiment Manager',
    summary: 'Record hypotheses, independent and control variables, step-by-step procedures, and trial comparisons.',
    metricLabel: (w) => `${w.experiments.length} experiments`,
  },
  {
    num: '07.',
    id: 'datasets',
    title: 'Dataset Manager',
    summary: 'Inspect CSV and JSON datasets, compute descriptive statistics, view distributions, and export tables.',
    metricLabel: (w) =>
      `${w.datasets.reduce((acc, d) => acc + d.rows.length, 0).toLocaleString()} records`,
  },
  {
    num: '08.',
    id: 'analytics',
    title: 'Research Analytics',
    summary: 'Visualize completion curves, cross-module activity, experiment baselines, and milestone timelines.',
    metricLabel: (w) =>
      `${w.projects.reduce((acc, p) => acc + p.milestones.length, 0)} tracked milestones`,
  },
  {
    num: '09.',
    id: 'export',
    title: 'Export Center',
    summary: 'Generate Markdown summaries, printable PDF reports, formatted bibliographies, and JSON backups.',
    metricLabel: () => 'PDF · Markdown · JSON',
  },
];

const WORKFLOW_STAGES = [
  {
    step: '01.',
    title: 'Scope study objectives and milestones',
    detail:
      'Structure each investigation with formal objectives, stage transitions, deliverable deadlines, and linked assets.',
  },
  {
    step: '02.',
    title: 'Synthesize manuscripts and formatted citations',
    detail:
      'Store PDFs alongside page-anchored notes and generate clean APA, MLA, Chicago, or IEEE reference lists.',
  },
  {
    step: '03.',
    title: 'Execute experiments and validate datasets',
    detail:
      'Log controlled trials, compare observed metrics against baselines, and calculate column statistics on imported CSV/JSON tables.',
  },
  {
    step: '04.',
    title: 'Compile peer-review and archive packages',
    detail:
      'Produce printable PDF reports, Markdown dossiers, BibTeX/RIS files, and complete local JSON workspace snapshots.',
  },
];

export function LandingPage({ workspace, onEnterWorkspace }: LandingPageProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeProjectsCount = workspace.projects.filter(
    (p) => p.status === 'Active' || p.status === 'In Review'
  ).length;
  const totalDatasetRows = workspace.datasets.reduce((acc, d) => acc + d.rows.length, 0);
  const totalTrials = workspace.experiments.reduce((acc, e) => acc + e.observations.length, 0);

  const markFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F7] text-[#2D2A32] flex flex-col">
      {/* Top Navigation Bar — Exact 3-Zone Contract, Full Width, Zero Side Gap */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-[#E6E1EE] px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="font-editorial text-xl font-semibold tracking-tight text-[#2D2A32] whitespace-nowrap shrink-0"
        >
          ResearchOS
        </a>

        <nav
          aria-label="Primary landing navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#625C6C]"
        >
          <a
            href="#capabilities"
            className="hover:text-[#2D2A32] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Capabilities
          </a>
          <a
            href="#modules"
            className="hover:text-[#2D2A32] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Modules
          </a>
          <a
            href="#workflow"
            className="hover:text-[#2D2A32] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Workflow
          </a>
          <a
            href="#workspace-preview"
            className="hover:text-[#2D2A32] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Active Studies
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onEnterWorkspace('dashboard')}
            className="px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Workspace
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full divide-y divide-[#E6E1EE]">
        {/* Section 1: Full-Bleed Asymmetric Split Hero */}
        <section className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] bg-[#FAF9F7]">
          <div className="lg:col-span-6 px-6 sm:px-10 lg:px-14 py-12 lg:py-16 flex flex-col justify-between gap-10">
            <div className="space-y-6">
              <p className="text-xs font-medium text-[#5E4B8B]">
                Academic Research Management &amp; Scientific Productivity Platform
              </p>
              <h1 className="font-editorial text-[clamp(2.25rem,3.9vw,3.6rem)] font-semibold leading-[1.08] tracking-tight text-[#2D2A32] text-balance">
                A unified workspace for structured scientific inquiry.
              </h1>
              <p className="text-[15px] sm:text-base text-[#625C6C] leading-relaxed">
                Manage research projects, read and annotate PDF literature, format APA, MLA,
                Chicago, and IEEE bibliographies, log controlled experiments, analyze CSV and JSON
                datasets, and compile publication-ready reports with local JSON persistence.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('dashboard')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Research Workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('projects')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#2D2A32] hover:text-[#5E4B8B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Inspect Active Projects
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-[#E6E1EE] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#625C6C]">
              <span>9 integrated research modules</span>
              <span aria-hidden="true">·</span>
              <span>Local JSON &amp; browser storage</span>
              <span aria-hidden="true">·</span>
              <span>BibTeX, RIS, CSV &amp; printable PDF export</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[340px] lg:min-h-[540px] bg-[#ECE6F6] overflow-hidden">
            {!failedImages.hero ? (
              <img
                src={HERO_IMAGE}
                alt="Sunlit university research library and scientific workbench with open academic journals and stone study table"
                referrerPolicy="no-referrer"
                onError={() => markFailed('hero')}
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-[#F5F2FA] to-[#E6DFEF] text-[#5E4B8B]">
                <BookOpen className="w-10 h-10 mb-3" />
                <span className="font-editorial text-xl text-[#2D2A32]">
                  ResearchOS Academic Workbench
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Live Workspace Metrics Strip — Full-Width 4-Column Row */}
        <section
          aria-label="Workspace overview metrics"
          className="w-full grid grid-cols-2 lg:grid-cols-4 bg-white divide-y lg:divide-y-0 divide-x divide-[#E6E1EE]"
        >
          <button
            type="button"
            onClick={() => onEnterWorkspace('projects')}
            className="px-6 py-5 text-left hover:bg-[#FAF8FD] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#625C6C]">Active Research Studies</div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#2D2A32] mt-1">
              {activeProjectsCount}
              <span className="text-sm font-normal text-[#8C8596] ml-1.5">
                / {workspace.projects.length} total
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onEnterWorkspace('library')}
            className="px-6 py-5 text-left hover:bg-[#FAF8FD] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#625C6C]">Indexed Papers &amp; Citations</div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#2D2A32] mt-1">
              {workspace.papers.length + workspace.references.length}
              <span className="text-sm font-normal text-[#8C8596] ml-1.5">records</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onEnterWorkspace('experiments')}
            className="px-6 py-5 text-left hover:bg-[#FAF8FD] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#625C6C]">Controlled Experiments</div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#2D2A32] mt-1">
              {workspace.experiments.length}
              <span className="text-sm font-normal text-[#8C8596] ml-1.5">
                · {totalTrials} trials
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onEnterWorkspace('datasets')}
            className="px-6 py-5 text-left hover:bg-[#FAF8FD] transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#625C6C]">Analyzed Dataset Rows</div>
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#2D2A32] mt-1">
              {totalDatasetRows.toLocaleString()}
              <span className="text-sm font-normal text-[#8C8596] ml-1.5">
                across {workspace.datasets.length} sets
              </span>
            </div>
          </button>
        </section>

        {/* Section 2: Asymmetric Bento Capabilities Grid */}
        <section id="capabilities" className="w-full bg-white">
          <div className="px-6 sm:px-10 py-8 bg-[#FAF9F7] border-b border-[#E6E1EE] flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#2D2A32] text-balance">
                Built for the complete research lifecycle
              </h2>
              <p className="text-sm text-[#625C6C] mt-1.5">
                Every literature annotation, citation entry, experiment trial, and statistical
                summary stays linked inside one local workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('dashboard')}
              className="text-xs font-medium text-[#5E4B8B] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              Launch Dashboard →
            </button>
          </div>

          {/* Upper Asymmetric Bento Row (7 / 5 split) */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 bg-[#E6E1EE] gap-px border-b border-[#E6E1EE]">
            <article className="lg:col-span-7 bg-white grid grid-cols-1 md:grid-cols-12 items-stretch">
              <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="font-mono text-xs text-[#5E4B8B]">01.</div>
                  <h3 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                    Literature Library &amp; Citation Management
                  </h3>
                  <p className="text-sm text-[#625C6C] leading-relaxed">
                    Upload PDF manuscripts, group literature into collections, search metadata across
                    large archives, and render formatted APA, MLA, Chicago, or IEEE bibliographies
                    with BibTeX and RIS import/export.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[#F2EEF7]">
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('library')}
                    className="text-xs font-medium text-[#5E4B8B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Open Research Library →
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('references')}
                    className="text-xs font-medium text-[#625C6C] hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
                  >
                    Reference Manager
                  </button>
                </div>
              </div>

              <div className="md:col-span-6 min-h-[240px] bg-[#F5F2FA] overflow-hidden border-t md:border-t-0 md:border-l border-[#E6E1EE]">
                {!failedImages.literature ? (
                  <img
                    src={LITERATURE_IMAGE}
                    alt="Annotated scientific monographs and archival folders on a limestone reading desk"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed('literature')}
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-[#5E4B8B]">
                    <BookOpen className="w-8 h-8 mb-2" />
                    <span className="text-xs font-medium">Literature &amp; Citations</span>
                  </div>
                )}
              </div>
            </article>

            <article className="lg:col-span-5 bg-white flex flex-col justify-between">
              <div className="h-56 bg-[#F5F2FA] overflow-hidden border-b border-[#E6E1EE]">
                {!failedImages.lab ? (
                  <img
                    src={LAB_IMAGE}
                    alt="Precision scientific glassware and optical laboratory instrument on a matte research bench"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed('lab')}
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-[#5E4B8B]">
                    <FlaskConical className="w-8 h-8 mb-2" />
                    <span className="text-xs font-medium">Laboratory &amp; Datasets</span>
                  </div>
                )}
              </div>

              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <div className="font-mono text-xs text-[#5E4B8B]">02.</div>
                  <h3 className="font-editorial text-xl font-semibold text-[#2D2A32]">
                    Experiments &amp; Descriptive Statistics
                  </h3>
                  <p className="text-sm text-[#625C6C] leading-relaxed">
                    Document hypotheses, controlled variables, and trial logs alongside CSV and JSON
                    datasets with instant mean, median, standard deviation, and distribution charts.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[#F2EEF7]">
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('experiments')}
                    className="text-xs font-medium text-[#5E4B8B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Open Experiments →
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace('datasets')}
                    className="text-xs font-medium text-[#625C6C] hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
                  >
                    Dataset Manager
                  </button>
                </div>
              </div>
            </article>
          </div>

          {/* Lower Capabilities Row (3 flush columns) */}
          <div className="w-full grid grid-cols-1 md:grid-cols-3 bg-[#E6E1EE] gap-px">
            <div className="bg-white p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="font-mono text-xs text-[#5E4B8B]">03.</div>
                <h3 className="text-base font-semibold text-[#2D2A32]">
                  Linked Markdown Research Notebook
                </h3>
                <p className="text-xs text-[#625C6C] leading-relaxed">
                  Draft structured Markdown notes, flag critical evidence with highlight syntax,
                  connect related entries with wiki-style backlinks, and autosave locally.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace('notes')}
                className="text-xs font-medium text-[#5E4B8B] hover:underline text-left whitespace-nowrap cursor-pointer"
              >
                Open Research Notes →
              </button>
            </div>

            <div className="bg-white p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="font-mono text-xs text-[#5E4B8B]">04.</div>
                <h3 className="text-base font-semibold text-[#2D2A32]">
                  Longitudinal Analytics &amp; Timelines
                </h3>
                <p className="text-xs text-[#625C6C] leading-relaxed">
                  Monitor weighted project completion, cross-module activity volume, experiment
                  baseline deltas, and chronological milestone trajectories.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace('analytics')}
                className="text-xs font-medium text-[#5E4B8B] hover:underline text-left whitespace-nowrap cursor-pointer"
              >
                Open Research Analytics →
              </button>
            </div>

            <div className="bg-white p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="font-mono text-xs text-[#5E4B8B]">05.</div>
                <h3 className="text-base font-semibold text-[#2D2A32]">
                  Publication &amp; Archive Export Center
                </h3>
                <p className="text-xs text-[#625C6C] leading-relaxed">
                  Compile single-project or full-portfolio Markdown dossiers, printable PDF reports,
                  BibTeX/RIS packages, and portable local JSON backups.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace('export')}
                className="text-xs font-medium text-[#5E4B8B] hover:underline text-left whitespace-nowrap cursor-pointer"
              >
                Open Export Center →
              </button>
            </div>
          </div>
        </section>

        {/* Section 3: Complete 9-Module Interactive Directory */}
        <section id="modules" className="w-full bg-white">
          <div className="px-6 sm:px-10 py-8 bg-[#FAF9F7] border-b border-[#E6E1EE] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#2D2A32]">
                Nine integrated modules
              </h2>
              <p className="text-sm text-[#625C6C] mt-1">
                Select any module to open it directly with your current research records.
              </p>
            </div>
            <span className="font-mono text-xs text-[#8C8596] tabular-nums whitespace-nowrap">
              Updated {formatShortDate(workspace.updatedAt)}
            </span>
          </div>

          <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 bg-[#E6E1EE] gap-px">
            {MODULE_DIRECTORY.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={() => onEnterWorkspace(mod.id)}
                className="bg-white p-6 text-left hover:bg-[#FAF8FD] transition-colors flex flex-col justify-between gap-4 group cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs text-[#5E4B8B]">{mod.num}</span>
                    <span className="font-mono tabular-nums text-[11px] text-[#8C8596]">
                      {mod.metricLabel(workspace)}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#2D2A32] group-hover:text-[#5E4B8B] transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#625C6C] leading-relaxed">{mod.summary}</p>
                </div>

                <div className="text-xs font-medium text-[#5E4B8B] flex items-center gap-1 pt-2 border-t border-[#F2EEF7]">
                  <span>Open module</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Section 4: Workflow & Live Active Studies Preview */}
        <section
          id="workflow"
          className="w-full grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE] bg-white"
        >
          {/* Left: Structured Workflow */}
          <div className="lg:col-span-6 p-6 sm:p-10 space-y-6 bg-[#FAF9F7]">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#2D2A32]">
                Reproducible research workflow
              </h2>
              <p className="text-sm text-[#625C6C] mt-1">
                From initial hypothesis to peer-reviewed manuscript without external cloud lock-in.
              </p>
            </div>

            <div className="divide-y divide-[#E6E1EE] border-y border-[#E6E1EE]">
              {WORKFLOW_STAGES.map((stage) => (
                <div key={stage.step} className="py-4 flex items-start gap-4">
                  <span className="font-mono text-xs font-semibold text-[#5E4B8B] pt-0.5 shrink-0">
                    {stage.step}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#2D2A32]">{stage.title}</h3>
                    <p className="text-xs text-[#625C6C] mt-1 leading-relaxed">{stage.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Live Active Projects Snapshot */}
          <div id="workspace-preview" className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6 bg-white">
            <div className="space-y-5">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#2D2A32]">
                    Active studies in your workspace
                  </h2>
                  <p className="text-sm text-[#625C6C] mt-1">
                    Resume directly inside any project workspace.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('projects')}
                  className="text-xs font-medium text-[#5E4B8B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  All projects →
                </button>
              </div>

              <div className="divide-y divide-[#E6E1EE] border-y border-[#E6E1EE]">
                {workspace.projects.slice(0, 4).map((project) => {
                  const pct = computeProjectProgress(project);
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onEnterWorkspace('projects', project.id)}
                      className="w-full py-4 text-left hover:bg-[#FAF8FD] transition-colors flex items-center justify-between gap-4 px-2 -mx-2 rounded cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#625C6C] flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[#5E4B8B]">{project.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.discipline}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.stage}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#2D2A32] mt-0.5 truncate">
                          {project.title}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-sm font-semibold text-[#2D2A32]">
                          {pct}%
                        </div>
                        <div className="text-[11px] text-[#8C8596]">{project.status}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#625C6C]">
                All workspace changes persist automatically to local JSON storage.
              </span>
              <button
                type="button"
                onClick={() => onEnterWorkspace('dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Enter Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Full-Bleed Footer */}
      <footer className="w-full bg-[#F5F2FA] border-t border-[#E6E1EE] px-6 sm:px-10 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="font-editorial text-lg font-semibold text-[#2D2A32]">ResearchOS</div>
            <p className="text-xs text-[#625C6C]">
              Local-first research management for scientific teams and independent scholars.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#625C6C]">
            <button
              type="button"
              onClick={() => onEnterWorkspace('dashboard')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('projects')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Projects
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('library')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Library
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('experiments')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Experiments
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('datasets')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Datasets
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('export')}
              className="hover:text-[#2D2A32] whitespace-nowrap cursor-pointer"
            >
              Export Center
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
