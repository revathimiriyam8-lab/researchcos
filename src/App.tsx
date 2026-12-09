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
                const active = activeModule === item.id;
                const count = countFor(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#ECE6F6] text-[#2D2A32] font-semibold'
                          : 'text-[#625C6C] hover:bg-[#EFEAF7]/70 hover:text-[#2D2A32]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#5E4B8B]' : 'text-[#8C8596]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {count !== null && (
                        <span className="font-mono tabular-nums text-[11px] text-[#8C8596]">
                          {count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-5 py-3.5 border-t border-[#E6E1EE] flex items-center justify-between gap-2 text-[11px] text-[#8C8596]">
        <span>Local JSON · {workspace.projects.length} projects</span>
        <button
          type="button"
          onClick={() => {
            setShowLanding(true);
            setMobileNavOpen(false);
          }}
          className="text-[#5E4B8B] hover:underline whitespace-nowrap cursor-pointer"
        >
          Home
        </button>
      </div>
    </div>
  );

  if (showLanding) {
    return (
      <LandingPage workspace={workspace} onEnterWorkspace={enterWorkspaceFromLanding} />
    );
  }

  return (
    <div className="min-h-screen w-full flex bg-[#FAF9F7] text-[#2D2A32]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#F5F2FA] border-r border-[#E6E1EE] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#2D2A32]/35"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-[#F5F2FA] border-r border-[#E6E1EE] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace Area — Full-bleed edge-to-edge */}
      <div className="flex-1 min-w-0 w-full flex flex-col">
        {/* Contextual Top Bar */}
        <header className="no-print sticky top-0 z-30 w-full bg-white border-b border-[#E6E1EE] px-5 h-14 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1 text-[#2D2A32] hover:bg-[#ECE6F6] rounded-md cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#625C6C] min-w-0">
              <button
                type="button"
                onClick={() => setShowLanding(true)}
                className="hidden sm:inline whitespace-nowrap hover:text-[#2D2A32] cursor-pointer"
              >
                ResearchOS
              </button>
              <span className="hidden sm:inline text-[#C5B8DF]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#2D2A32] truncate">{currentMeta.title}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentMeta.primaryActionLabel && (
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="px-4 py-1.5 text-xs font-medium bg-[#5E4B8B] text-white rounded-md hover:bg-[#4A3973] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentMeta.primaryActionLabel}
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport — Zero outer left/right margin or max-width cap */}
        <main className="flex-1 w-full min-w-0">
          <div className="no-print px-5 py-5 bg-[#FAF9F7] border-b border-[#E6E1EE]">
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#2D2A32] text-balance">
              {currentMeta.title}
            </h1>
            <p className="text-sm text-[#625C6C] mt-1">{currentMeta.subtitle}</p>
          </div>

          {syncError && (
            <div className="no-print text-xs text-[#A6681B] bg-[#FDF8EE] border-b border-[#EBD8B5] px-5 py-2.5">
              {syncError}
            </div>
          )}

          {isLoading ? (
            <div className="divide-y divide-[#E6E1EE] bg-white">
              <div className="h-24 bg-white animate-pulse" />
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1EE]">
                <div className="h-64 bg-white animate-pulse" />
                <div className="h-64 bg-white animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeModule === 'dashboard' && (
                <DashboardModule workspace={workspace} onNavigate={navigateTo} />
              )}
              {activeModule === 'projects' && (
                <ProjectsModule
                  workspace={workspace}
                  initialProjectId={focusId}
                  openCreateTrigger={createTriggers.projects}
                  onUpdateWorkspace={updateWorkspace}
                  onNavigate={navigateTo}
                />
              )}
              {activeModule === 'library' && (
                <LibraryModule
                  workspace={workspace}
                  initialPaperId={focusId}
                  openCreateTrigger={createTriggers.library}
                  onUpdateWorkspace={updateWorkspace}
                />
              )}
              {activeModule === 'references' && (
                <ReferencesModule
                  workspace={workspace}
                  openCreateTrigger={createTriggers.references}
                  onUpdateWorkspace={updateWorkspace}
                />
              )}
              {activeModule === 'notes' && (
                <NotesModule
                  workspace={workspace}
                  initialNoteId={focusId}
                  openCreateTrigger={createTriggers.notes}
                  saveState={saveState}
                  lastSavedAt={lastSavedAt}
                  onUpdateWorkspace={updateWorkspace}
                />
              )}
              {activeModule === 'experiments' && (
                <ExperimentsModule
                  workspace={workspace}
                  initialExperimentId={focusId}
                  openCreateTrigger={createTriggers.experiments}
                  onUpdateWorkspace={updateWorkspace}
                />
              )}
              {activeModule === 'datasets' && (
                <DatasetsModule
                  workspace={workspace}
                  initialDatasetId={focusId}
                  openCreateTrigger={createTriggers.datasets}
                  onUpdateWorkspace={updateWorkspace}
                />
              )}
              {activeModule === 'analytics' && (
                <AnalyticsModule workspace={workspace} onNavigate={navigateTo} />
              )}
              {activeModule === 'export' && (
                <ExportModule
                  workspace={workspace}
                  onReplaceWorkspace={replaceWorkspace}
                  onResetWorkspace={resetWorkspace}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
