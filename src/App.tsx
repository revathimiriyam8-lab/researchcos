import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Database,
  Download,
  FileText,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Quote,
  X,
} from 'lucide-react';
import { LandingPage } from './components/LandingPage.tsx';
import { useWorkspace } from './hooks/useWorkspace.ts';
import { AnalyticsModule } from './modules/AnalyticsModule.tsx';
import { DashboardModule } from './modules/DashboardModule.tsx';
import { DatasetsModule } from './modules/DatasetsModule.tsx';
import { ExperimentsModule } from './modules/ExperimentsModule.tsx';
import { ExportModule } from './modules/ExportModule.tsx';
import { LibraryModule } from './modules/LibraryModule.tsx';
import { NotesModule } from './modules/NotesModule.tsx';
import { ProjectsModule } from './modules/ProjectsModule.tsx';
import { ReferencesModule } from './modules/ReferencesModule.tsx';
import type { ModuleId } from './types/research.ts';

interface NavGroup {
  label: string;
  items: Array<{
    id: ModuleId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
    ],
  },
  {
    label: 'Knowledge',
    items: [
      { id: 'library', label: 'Research Library', icon: BookOpen },
      { id: 'references', label: 'Reference Manager', icon: Quote },
      { id: 'notes', label: 'Research Notes', icon: FileText },
    ],
  },
  {
    label: 'Laboratory',
    items: [
      { id: 'experiments', label: 'Experiments', icon: FlaskConical },
      { id: 'datasets', label: 'Dataset Manager', icon: Database },
    ],
  },
  {
    label: 'Insights & Output',
    items: [
      { id: 'analytics', label: 'Research Analytics', icon: BarChart3 },
      { id: 'export', label: 'Export Center', icon: Download },
    ],
  },
];

const MODULE_META: Record<
  ModuleId,
  { title: string; subtitle: string; primaryActionLabel?: string }
> = {
  dashboard: {
    title: 'Research Dashboard',
    subtitle: 'Active projects, recent literature, deadlines, and scientific progress.',
    primaryActionLabel: 'New Project',
  },
  projects: {
    title: 'Project Management',
    subtitle: 'Objectives, research stages, milestones, tasks, and dedicated project workspaces.',
    primaryActionLabel: 'New Project',
  },
  library: {
    title: 'Research Library',
    subtitle: 'Papers, PDF manuscripts, curated collections, and page-anchored annotations.',
    primaryActionLabel: 'Add Paper / PDF',
  },
  references: {
    title: 'Reference Manager',
    subtitle: 'APA, MLA, Chicago, and IEEE citations with BibTeX and RIS exchange.',
    primaryActionLabel: 'New Citation',
  },
  notes: {
    title: 'Research Notes',
    subtitle: 'Markdown notebook with highlighted findings, cross-linked notes, and local autosave.',
    primaryActionLabel: 'New Note',
  },
  experiments: {
    title: 'Experiment Manager',
    subtitle: 'Hypotheses, controlled variables, procedures, trial logs, and outcome comparison.',
    primaryActionLabel: 'New Experiment',
  },
  datasets: {
    title: 'Dataset Manager',
    subtitle: 'CSV and JSON exploration, descriptive statistics, and processed data export.',
    primaryActionLabel: 'Import Dataset',
  },
  analytics: {
    title: 'Research Analytics',
    subtitle: 'Completion trajectories, activity analysis, experiment comparisons, and timelines.',
  },
  export: {
    title: 'Export Center',
    subtitle: 'Project reports, printable PDF layouts, bibliographies, and local JSON archives.',
  },
};

export default function App() {
  const {
    workspace,
    isLoading,
    saveState,
    lastSavedAt,
    syncError,
    updateWorkspace,
    replaceWorkspace,
    resetWorkspace,
  } = useWorkspace();

  const [showLanding, setShowLanding] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [createTriggers, setCreateTriggers] = useState<Partial<Record<ModuleId, number>>>({});

  const navigateTo = (module: ModuleId, targetFocusId?: string) => {
    setShowLanding(false);
    setActiveModule(module);
    setFocusId(targetFocusId);
    setMobileNavOpen(false);
  };

  const enterWorkspaceFromLanding = (module: ModuleId = 'dashboard', targetFocusId?: string) => {
    setActiveModule(module);
    setFocusId(targetFocusId);
    setShowLanding(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handlePrimaryAction = () => {
    if (activeModule === 'dashboard') {
      setActiveModule('projects');
      setFocusId(undefined);
      setCreateTriggers((prev) => ({ ...prev, projects: (prev.projects || 0) + 1 }));
      return;
    }
    setCreateTriggers((prev) => ({ ...prev, [activeModule]: (prev[activeModule] || 0) + 1 }));
  };

  const countFor = (id: ModuleId): number | null => {
    switch (id) {
      case 'projects':
        return workspace.projects.length;
      case 'library':
        return workspace.papers.length;
      case 'references':
        return workspace.references.length;
      case 'notes':
        return workspace.notes.length;
      case 'experiments':
        return workspace.experiments.length;
      case 'datasets':
        return workspace.datasets.length;
      default:
        return null;
    }
  };

  const currentMeta = MODULE_META[activeModule];

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-[#E6E1EE] flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setShowLanding(true);
            setMobileNavOpen(false);
          }}
          className="font-editorial text-xl font-semibold tracking-tight text-[#2D2A32] whitespace-nowrap cursor-pointer"
        >
          ResearchOS
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-[#625C6C] hover:text-[#2D2A32] cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary modules">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#8C8596]">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
