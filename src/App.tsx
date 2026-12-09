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
