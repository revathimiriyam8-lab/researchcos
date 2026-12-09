import { useMemo } from 'react';
import { ArrowUpRight, CalendarClock, FileText, FolderKanban } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type { ModuleId, WorkspaceData } from '../types/research.ts';
import {
  computeProjectProgress,
  daysUntil,
  formatShortDate,
  formatTimestamp,
} from '../utils/workspaceHelpers.ts';

interface DashboardModuleProps {
  workspace: WorkspaceData;
  onNavigate: (module: ModuleId, focusId?: string) => void;
}

export function DashboardModule({ workspace, onNavigate }: DashboardModuleProps) {
  const activeProjects = useMemo(
    () => workspace.projects.filter((p) => p.status !== 'Completed'),
    [workspace.projects]
  );

  const avgCompletion = useMemo(() => {
    if (workspace.projects.length === 0) return 0;
    const sum = workspace.projects.reduce((acc, p) => acc + computeProjectProgress(p), 0);
    return Math.round(sum / workspace.projects.length);
  }, [workspace.projects]);

  const upcomingDeadlines = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      projectTitle: string;
      projectId: string;
      kind: 'Milestone' | 'Task';
      dueDate: string;
      daysLeft: number;
    }> = [];

    for (const proj of workspace.projects) {
      for (const ms of proj.milestones) {
        if (!ms.completed && ms.dueDate) {
          items.push({
            id: ms.id,
            title: ms.title,
            projectTitle: proj.code,
            projectId: proj.id,
            kind: 'Milestone',
            dueDate: ms.dueDate,
            daysLeft: daysUntil(ms.dueDate),
          });
        }
      }
      for (const task of proj.tasks) {
        if (!task.completed && task.dueDate) {
          items.push({
            id: task.id,
            title: task.title,
            projectTitle: proj.code,
            projectId: proj.id,
            kind: 'Task',
            dueDate: task.dueDate,
            daysLeft: daysUntil(task.dueDate),
          });
        }
      }
    }

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 7);
  }, [workspace.projects]);

  const recentDocuments = useMemo(() => {
    const paperItems = workspace.papers.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: `${p.authors[0] || 'Unknown'}${p.authors.length > 1 ? ' et al.' : ''} · ${p.year} · ${p.venue || 'Library Paper'}`,
      updatedAt: p.updatedAt,
      kind: 'Paper' as const,
      targetModule: 'library' as ModuleId,
    }));
    const noteItems = workspace.notes.map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: `Research Note · ${n.findings.length} pinned finding${n.findings.length === 1 ? '' : 's'}`,
      updatedAt: n.updatedAt,
      kind: 'Note' as const,
      targetModule: 'notes' as ModuleId,
    }));
    return [...paperItems, ...noteItems]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6);
  }, [workspace.papers, workspace.notes]);

  const progressChartConfig = useMemo<ChartConfiguration>(() => {
    const labels = workspace.projects.map((p) => p.code);
    const values = workspace.projects.map((p) => computeProjectProgress(p));
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Completion (%)',
            data: values,
            backgroundColor: values.map((v) => (v === 100 ? '#4A7C6F' : '#5E4B8B')),
            borderRadius: 4,
            barThickness: 18,
          },
