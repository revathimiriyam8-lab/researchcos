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

